// Antre notifier service.
// Consumes ticket events from Amazon SQS, stores a notification log in Amazon DynamoDB
// and exposes a small read API used by the dashboard.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/sqs"
)

type Config struct {
	SQSURL        string
	DynamoTable   string
	Region        string
	SQSEndpoint   string // only for local development (ElasticMQ)
	DDBEndpoint   string // only for local development (DynamoDB Local)
	Port          string
	Env           string
	RetentionDays int
}

type TicketEvent struct {
	Type         string `json:"type"`
	TicketID     string `json:"ticket_id"`
	TicketNumber string `json:"ticket_number"`
	Poli         string `json:"poli"`
	PatientName  string `json:"patient_name"`
	Status       string `json:"status"`
	OccurredAt   string `json:"occurred_at"`
}

type Notification struct {
	TicketID     string `dynamodbav:"ticket_id" json:"ticket_id"`
	EventAt      string `dynamodbav:"event_at" json:"event_at"`
	Type         string `dynamodbav:"type" json:"type"`
	TicketNumber string `dynamodbav:"ticket_number" json:"ticket_number"`
	Poli         string `dynamodbav:"poli" json:"poli"`
	Message      string `dynamodbav:"message" json:"message"`
	ExpiresAt    int64  `dynamodbav:"expires_at" json:"expires_at"`
}

func loadConfig() (Config, error) {
	c := Config{
		SQSURL:      os.Getenv("SQS_URL"),
		DynamoTable: os.Getenv("DYNAMODB_TABLE"),
		Region:      getenv("AWS_REGION", "us-east-1"),
		SQSEndpoint: os.Getenv("SQS_ENDPOINT"),
		DDBEndpoint: os.Getenv("DYNAMODB_ENDPOINT"),
		Port:        getenv("PORT", "3001"),
		Env:         getenv("APP_ENV", "development"),
	}
	days, err := strconv.Atoi(getenv("RETENTION_DAYS", "30"))
	if err != nil {
		return c, fmt.Errorf("RETENTION_DAYS must be a number")
	}
	c.RetentionDays = days
	var missing []string
	if c.SQSURL == "" {
		missing = append(missing, "SQS_URL")
	}
	if c.DynamoTable == "" {
		missing = append(missing, "DYNAMODB_TABLE")
	}
	if len(missing) > 0 {
		return c, fmt.Errorf("missing required environment variables: %s", strings.Join(missing, ", "))
	}
	return c, nil
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

// BuildMessage renders the text shown on the clinic display / sent to the patient.
func BuildMessage(e TicketEvent) string {
	switch e.Type {
	case "TICKET_CREATED":
		return fmt.Sprintf("Nomor antrean %s (%s) untuk %s berhasil dibuat.", e.TicketNumber, e.Poli, e.PatientName)
	case "TICKET_CALLED":
		return fmt.Sprintf("Nomor antrean %s dipersilakan menuju %s.", e.TicketNumber, e.Poli)
	default:
		return fmt.Sprintf("Event %s untuk nomor %s.", e.Type, e.TicketNumber)
	}
}

type Server struct {
	cfg    Config
	sqs    *sqs.Client
	ddb    *dynamodb.Client
	lastOK time.Time
}

func (s *Server) poll(ctx context.Context) {
	for ctx.Err() == nil {
		out, err := s.sqs.ReceiveMessage(ctx, &sqs.ReceiveMessageInput{
			QueueUrl:            aws.String(s.cfg.SQSURL),
			MaxNumberOfMessages: 10,
			WaitTimeSeconds:     20,
		})
		if err != nil {
			if ctx.Err() == nil {
				log.Printf(`{"level":"error","msg":"receive failed","error":%q}`, err.Error())
				time.Sleep(5 * time.Second)
			}
			continue
		}
		s.lastOK = time.Now()
		for _, m := range out.Messages {
			if err := s.handle(ctx, aws.ToString(m.Body)); err != nil {
				// leave the message in the queue; after maxReceiveCount it goes to the DLQ
				log.Printf(`{"level":"error","msg":"handle failed","error":%q}`, err.Error())
				continue
			}
			_, _ = s.sqs.DeleteMessage(ctx, &sqs.DeleteMessageInput{QueueUrl: aws.String(s.cfg.SQSURL), ReceiptHandle: m.ReceiptHandle})
		}
	}
}

func (s *Server) handle(ctx context.Context, body string) error {
	var e TicketEvent
	if err := json.Unmarshal([]byte(body), &e); err != nil {
		return fmt.Errorf("invalid event: %w", err)
	}
	if e.TicketID == "" || e.Type == "" {
		return fmt.Errorf("event without ticket_id/type")
	}
	if e.OccurredAt == "" {
		e.OccurredAt = time.Now().UTC().Format(time.RFC3339)
	}
	n := Notification{
		TicketID:     e.TicketID,
		EventAt:      e.OccurredAt + "#" + e.Type,
		Type:         e.Type,
		TicketNumber: e.TicketNumber,
		Poli:         e.Poli,
		Message:      BuildMessage(e),
		ExpiresAt:    time.Now().Add(time.Duration(s.cfg.RetentionDays) * 24 * time.Hour).Unix(),
	}
	item, err := attributevalue.MarshalMap(n)
	if err != nil {
		return err
	}
	_, err = s.ddb.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(s.cfg.DynamoTable), Item: item})
	if err == nil {
		log.Printf(`{"level":"info","msg":"notification stored","ticket":%q,"type":%q}`, e.TicketNumber, e.Type)
	}
	return err
}

func (s *Server) scanAll(ctx context.Context) ([]Notification, error) {
	var items []Notification
	p := dynamodb.NewScanPaginator(s.ddb, &dynamodb.ScanInput{TableName: aws.String(s.cfg.DynamoTable)})
	for p.HasMorePages() {
		page, err := p.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		var batch []Notification
		if err := attributevalue.UnmarshalListOfMaps(page.Items, &batch); err != nil {
			return nil, err
		}
		items = append(items, batch...)
		if len(items) > 5000 {
			break
		}
	}
	return items, nil
}

// ensureLocalTable creates the table in DynamoDB Local only. In AWS the table is created by Terraform.
func (s *Server) ensureLocalTable(ctx context.Context) {
	for i := 0; i < 15; i++ {
		_, err := s.ddb.CreateTable(ctx, &dynamodb.CreateTableInput{
			TableName: aws.String(s.cfg.DynamoTable),
			AttributeDefinitions: []types.AttributeDefinition{
				{AttributeName: aws.String("ticket_id"), AttributeType: types.ScalarAttributeTypeS},
				{AttributeName: aws.String("event_at"), AttributeType: types.ScalarAttributeTypeS},
			},
			KeySchema: []types.KeySchemaElement{
				{AttributeName: aws.String("ticket_id"), KeyType: types.KeyTypeHash},
				{AttributeName: aws.String("event_at"), KeyType: types.KeyTypeRange},
			},
			BillingMode: types.BillingModePayPerRequest,
		})
		if err == nil || strings.Contains(err.Error(), "ResourceInUse") {
			log.Printf("local table %s ready", s.cfg.DynamoTable)
			return
		}
		time.Sleep(2 * time.Second)
	}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/notify/health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		_, err := s.ddb.DescribeTable(ctx, &dynamodb.DescribeTableInput{TableName: aws.String(s.cfg.DynamoTable)})
		status, code := "healthy", http.StatusOK
		if err != nil {
			status, code = "degraded", http.StatusServiceUnavailable
		}
		writeJSON(w, code, map[string]any{"status": status, "service": "notifier", "env": s.cfg.Env, "last_poll": s.lastOK.UTC().Format(time.RFC3339)})
	})
	mux.HandleFunc("GET /api/notify/stats", func(w http.ResponseWriter, r *http.Request) {
		items, err := s.scanAll(r.Context())
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		byType := map[string]int{}
		byPoli := map[string]int{}
		for _, n := range items {
			byType[n.Type]++
			byPoli[n.Poli]++
		}
		writeJSON(w, 200, map[string]any{"total": len(items), "by_type": byType, "by_poli": byPoli})
	})
	mux.HandleFunc("GET /api/notify/recent", func(w http.ResponseWriter, r *http.Request) {
		items, err := s.scanAll(r.Context())
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		poli := strings.ToUpper(r.URL.Query().Get("poli"))
		var out []Notification
		for _, n := range items {
			if poli == "" || n.Poli == poli {
				out = append(out, n)
			}
		}
		sort.Slice(out, func(i, j int) bool { return out[i].EventAt > out[j].EventAt })
		if len(out) > 20 {
			out = out[:20]
		}
		if out == nil {
			out = []Notification{}
		}
		writeJSON(w, 200, out)
	})
	return mux
}

func main() {
	cfg, err := loadConfig()
	if err != nil {
		log.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()

	opts := []func(*config.LoadOptions) error{config.WithRegion(cfg.Region)}
	awsCfg, err := config.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		log.Fatal(err)
	}
	s := &Server{
		cfg: cfg,
		sqs: sqs.NewFromConfig(awsCfg, func(o *sqs.Options) {
			if cfg.SQSEndpoint != "" {
				o.BaseEndpoint = aws.String(cfg.SQSEndpoint)
			}
		}),
		ddb: dynamodb.NewFromConfig(awsCfg, func(o *dynamodb.Options) {
			if cfg.DDBEndpoint != "" {
				o.BaseEndpoint = aws.String(cfg.DDBEndpoint)
			}
		}),
	}
	if cfg.DDBEndpoint != "" {
		s.ensureLocalTable(ctx)
	}
	go s.poll(ctx)

	srv := &http.Server{Addr: ":" + cfg.Port, Handler: s.routes(), ReadHeaderTimeout: 5 * time.Second}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("notifier listening on :%s (%s)", cfg.Port, cfg.Env)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
