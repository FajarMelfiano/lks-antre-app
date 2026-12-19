package main

import (
	"strings"
	"testing"
)

func TestBuildMessage(t *testing.T) {
	m := BuildMessage(TicketEvent{Type: "TICKET_CALLED", TicketNumber: "A-001", Poli: "UMUM"})
	if !strings.Contains(m, "A-001") || !strings.Contains(m, "UMUM") {
		t.Fatalf("unexpected message: %s", m)
	}
}

func TestLoadConfigMissing(t *testing.T) {
	t.Setenv("SQS_URL", "")
	t.Setenv("DYNAMODB_TABLE", "")
	if _, err := loadConfig(); err == nil {
		t.Fatal("expected error for missing env vars")
	}
}
