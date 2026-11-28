package dynamicqr

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestClientCreateShareAndDownload(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer dqr_live_demo" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/qr-codes":
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(QRCodeResponse{
				QRCode: QRCodeDetail{ID: 42, Name: "Menu", LinkURL: "https://dynamicqr.io/qr/menu"},
			})
		case r.Method == http.MethodPost && r.URL.Path == "/qr-codes/42/share":
			_ = json.NewEncoder(w).Encode(ShareLinkResponse{ShareURL: "https://dynamicqr.io/share/abc"})
		case r.Method == http.MethodGet && r.URL.Path == "/qr-codes/42/download/svg":
			_, _ = w.Write([]byte("<svg/>"))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	client := NewClient("dqr_live_demo", WithBaseURL(srv.URL))

	created, err := client.CreateQRCode(context.Background(), CreateQRCodeInput{
		Type: "link",
		Name: "Menu",
		Link: "https://example.com/menu",
	})
	if err != nil {
		t.Fatalf("CreateQRCode failed: %v", err)
	}
	if created.QRCode.ID != 42 {
		t.Fatalf("expected ID 42, got %d", created.QRCode.ID)
	}

	share, err := client.ToggleShareLink(context.Background(), 42, true, false)
	if err != nil || share.ShareURL != "https://dynamicqr.io/share/abc" {
		t.Fatalf("ToggleShareLink failed: %v %+v", err, share)
	}

	svg, err := client.DownloadSVG(context.Background(), 42)
	if err != nil || string(svg) != "<svg/>" {
		t.Fatalf("DownloadSVG failed: %v %q", err, string(svg))
	}
}

func TestVerifyWebhookSignature(t *testing.T) {
	secret := "whsec_demo"
	body := []byte(`{"event":"qr.scanned"}`)
	now := time.Now().Unix()

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(fmt.Sprintf("%d.", now)))
	mac.Write(body)
	sig := hex.EncodeToString(mac.Sum(nil))

	header := fmt.Sprintf("t=%d,v1=%s", now, sig)
	if !VerifyWebhookSignature(body, header, secret, 5*time.Minute) {
		t.Fatal("expected valid signature to pass")
	}
	if VerifyWebhookSignature([]byte(`{"event":"tampered"}`), header, secret, 5*time.Minute) {
		t.Fatal("expected tampered body to fail")
	}
	expired := fmt.Sprintf("t=%d,v1=%s", now-600, sig)
	if VerifyWebhookSignature(body, expired, secret, 5*time.Minute) {
		t.Fatal("expected expired signature to fail")
	}
}
