<p>
  <a href="https://dynamicqr.io/docs">
    <img src="https://dynamicqr.io/images/logo/brand.png" alt="DynamicQR" height="40" />
  </a>
</p>

# DynamicQR Official SDKs (TypeScript / Node.js & Go)

Official zero-dependency client libraries for the [DynamicQR REST API v1](https://dynamicqr.io/docs/api), including constant-time HMAC-SHA256 scan webhook verification.

[![Developer Docs](https://img.shields.io/badge/Docs-dynamicqr.io%2Fdocs-465fff?style=flat-square)](https://dynamicqr.io/docs)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-027a48?style=flat-square)](https://dynamicqr.io/openapi.json)
[![MCP Server](https://img.shields.io/badge/MCP-dynamicqr--mcp-7c3aed?style=flat-square)](https://github.com/dynamicqrio/dynamicqr-mcp)

## Packages

- [`./typescript`](./typescript): Zero-dependency ESM + TypeScript client (`Node.js 18+`, native `fetch`).
- [`./go`](./go): Idiomatic Go standard library client (`go 1.22+`, zero external dependencies).

## TypeScript / Node.js Quickstart

```ts
import { DynamicQRClient, verifyWebhookSignature } from './typescript/src/index.mjs';

const client = new DynamicQRClient({
  apiKey: process.env.DYNAMICQR_API_KEY!,
});

const { qr_code } = await client.createQRCode({
  type: 'link',
  name: 'App Download Poster',
  link: 'https://example.com/app',
  fg_color: '#465fff',
  dot_style: 'rounded',
  frame_style: 'bottom',
  frame_label: 'GET APP',
  routing_rules: [
    { type: 'os', match: 'ios', url: 'https://apps.apple.com/app/example' },
    { type: 'os', match: 'android', url: 'https://play.google.com/store/apps/details?id=com.example' },
  ],
});

console.log(qr_code.link_url);
const svg = await client.downloadSVG(qr_code.id);
const { share_url } = await client.toggleShareLink(qr_code.id, { enabled: true });
```

## Go Quickstart

```go
package main

import (
    "context"
    "fmt"
    "log"
    "os"

    dynamicqr "github.com/dynamicqrio/dynamicqr-sdk/go"
)

func main() {
    client := dynamicqr.NewClient(os.Getenv("DYNAMICQR_API_KEY"))

    created, err := client.CreateQRCode(context.Background(), dynamicqr.CreateQRCodeInput{
        Type:       "link",
        Name:       "Autumn Menu",
        Link:       "https://example.com/autumn-menu",
        FGColor:    "#465fff",
        DotStyle:   "rounded",
        FrameStyle: "bottom",
        FrameLabel: "SCAN ME",
    })
    if err != nil {
        log.Fatal(err)
    }
    fmt.Println(created.QRCode.LinkURL)
}
```

## Running Tests

```bash
# TypeScript / Node.js tests
node --test typescript/test/*.test.mjs

# Go tests
cd go && go test -v ./...
```

## Links

- [Developer Documentation](https://dynamicqr.io/docs)
- [REST API v1 Reference](https://dynamicqr.io/docs/api)
- [OpenAPI 3.1 & Postman Collection](https://github.com/dynamicqrio/api-docs)
- [Remote MCP Server & Bridge](https://github.com/dynamicqrio/dynamicqr-mcp)

## License

MIT
