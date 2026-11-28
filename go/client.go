// Package dynamicqr provides a zero-dependency Go client for the DynamicQR REST API v1
// and constant-time HMAC-SHA256 verification for qr.scanned webhooks.
package dynamicqr

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const DefaultBaseURL = "https://dynamicqr.io/api/v1"

// Client calls the DynamicQR REST API v1 using a personal Bearer API key.
type Client struct {
	apiKey     string
	baseURL    string
	httpClient *http.Client
}

// Option configures a Client.
type Option func(*Client)

// WithBaseURL overrides the default https://dynamicqr.io/api/v1 base URL.
func WithBaseURL(baseURL string) Option {
	return func(c *Client) {
		c.baseURL = strings.TrimRight(baseURL, "/")
	}
}

// WithHTTPClient overrides the default HTTP client.
func WithHTTPClient(hc *http.Client) Option {
	return func(c *Client) {
		if hc != nil {
			c.httpClient = hc
		}
	}
}

// NewClient constructs a DynamicQR API client.
func NewClient(apiKey string, opts ...Option) *Client {
	c := &Client{
		apiKey:     strings.TrimSpace(apiKey),
		baseURL:    DefaultBaseURL,
		httpClient: &http.Client{Timeout: 20 * time.Second},
	}
	for _, opt := range opts {
		opt(c)
	}
	return c
}

// APIError is returned when the DynamicQR API responds with a non-2xx status code.
type APIError struct {
	Status  int                 `json:"-"`
	Message string              `json:"message"`
	Errors  map[string][]string `json:"errors,omitempty"`
}

func (e *APIError) Error() string {
	if e.Message != "" {
		return fmt.Sprintf("dynamicqr api error (%d): %s", e.Status, e.Message)
	}
	return fmt.Sprintf("dynamicqr api error (%d)", e.Status)
}

// RoutingRule redirects matching visitors by OS, device, or ISO country code.
type RoutingRule struct {
	Type  string `json:"type"`
	Match string `json:"match"`
	URL   string `json:"url"`
}

// CreateQRCodeInput configures POST /api/v1/qr-codes.
type CreateQRCodeInput struct {
	Type           string        `json:"type"`
	Name           string        `json:"name"`
	Link           string        `json:"link,omitempty"`
	Slug           string        `json:"slug,omitempty"`
	FGColor        string        `json:"fg_color,omitempty"`
	BGColor        string        `json:"bg_color,omitempty"`
	DotStyle       string        `json:"dot_style,omitempty"`
	LogoData       string        `json:"logo_data,omitempty"`
	FrameStyle     string        `json:"frame_style,omitempty"`
	FrameLabel     string        `json:"frame_label,omitempty"`
	ExpiresAt      string        `json:"expires_at,omitempty"`
	FallbackURL    string        `json:"fallback_url,omitempty"`
	MaxScans       *int64        `json:"max_scans,omitempty"`
	AccessPassword string        `json:"access_password,omitempty"`
	Tags           []string      `json:"tags,omitempty"`
	CustomDomainID *uint64       `json:"custom_domain_id,omitempty"`
	RoutingRules   []RoutingRule `json:"routing_rules,omitempty"`
}

// QRCodeDetail is returned by create, get, and update endpoints.
type QRCodeDetail struct {
	ID           uint64        `json:"id"`
	Name         string        `json:"name"`
	Type         string        `json:"type"`
	Slug         string        `json:"slug"`
	LinkURL      string        `json:"link_url"`
	ShareURL     string        `json:"share_url"`
	ScansTotal   int64         `json:"scans_total"`
	RoutingRules []RoutingRule `json:"routing_rules"`
	SVG          string        `json:"svg"`
}

// QRCodeResponse wraps a single QR code response.
type QRCodeResponse struct {
	QRCode QRCodeDetail `json:"qr_code"`
}

// ShareLinkResponse is returned by POST /api/v1/qr-codes/{id}/share.
type ShareLinkResponse struct {
	ShareURL string `json:"share_url"`
}

// CreateQRCode creates a new dynamic or static QR code.
func (c *Client) CreateQRCode(ctx context.Context, input CreateQRCodeInput) (*QRCodeResponse, error) {
	var out QRCodeResponse
	if err := c.doJSON(ctx, http.MethodPost, "/qr-codes", input, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// GetQRCode fetches one QR code by ID.
func (c *Client) GetQRCode(ctx context.Context, id uint64) (*QRCodeResponse, error) {
	var out QRCodeResponse
	if err := c.doJSON(ctx, http.MethodGet, fmt.Sprintf("/qr-codes/%d", id), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// DeleteQRCode deletes one QR code and its scan history.
func (c *Client) DeleteQRCode(ctx context.Context, id uint64) error {
	return c.doJSON(ctx, http.MethodDelete, fmt.Sprintf("/qr-codes/%d", id), nil, nil)
}

// ToggleShareLink enables, regenerates, or disables a public read-only client analytics link.
func (c *Client) ToggleShareLink(ctx context.Context, id uint64, enabled, regenerate bool) (*ShareLinkResponse, error) {
	var out ShareLinkResponse
	body := map[string]bool{"enabled": enabled, "regenerate": regenerate}
	if err := c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/qr-codes/%d/share", id), body, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// DownloadSVG downloads the vector SVG image of a QR code.
func (c *Client) DownloadSVG(ctx context.Context, id uint64) ([]byte, error) {
	return c.doBytes(ctx, http.MethodGet, fmt.Sprintf("/qr-codes/%d/download/svg", id))
}

// DownloadPNG downloads a PNG image of a QR code at size px (64..4000).
func (c *Client) DownloadPNG(ctx context.Context, id uint64, size int) ([]byte, error) {
	path := fmt.Sprintf("/qr-codes/%d/download/png", id)
	if size > 0 {
		path += "?size=" + strconv.Itoa(size)
	}
	return c.doBytes(ctx, http.MethodGet, path)
}

func (c *Client) doJSON(ctx context.Context, method, path string, body any, dest any) error {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(encoded)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		apiErr := &APIError{Status: resp.StatusCode}
		_ = json.Unmarshal(raw, apiErr)
		return apiErr
	}
	if dest != nil && len(raw) > 0 {
		return json.Unmarshal(raw, dest)
	}
	return nil
}

func (c *Client) doBytes(ctx context.Context, method, path string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, &APIError{Status: resp.StatusCode, Message: string(raw)}
	}
	return raw, nil
}

// VerifyWebhookSignature validates the X-DynamicQR-Signature header
// (format: t=<unix>,v1=<hex>) using constant-time HMAC-SHA256 comparison.
func VerifyWebhookSignature(rawBody []byte, header, secret string, tolerance time.Duration) bool {
	if header == "" || secret == "" {
		return false
	}
	var tsStr, sig string
	for _, part := range strings.Split(header, ",") {
		k, v, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok {
			continue
		}
		switch k {
		case "t":
			tsStr = v
		case "v1":
			sig = v
		}
	}
	if tsStr == "" || sig == "" {
		return false
	}
	ts, err := strconv.ParseInt(tsStr, 10, 64)
	if err != nil {
		return false
	}
	if tolerance > 0 {
		delta := time.Since(time.Unix(ts, 0))
		if delta < -tolerance || delta > tolerance {
			return false
		}
	}

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(tsStr + "."))
	mac.Write(rawBody)
	expected := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(sig), []byte(expected))
}
