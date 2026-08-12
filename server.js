// Custom server entry point required for cPanel's "Setup Node.js App"
// (Phusion Passenger). Passenger does not run `npm start` — it expects
// an app file that starts an HTTP server itself, listening on the port
// Passenger assigns via process.env.PORT.
//
// This is NOT needed for Docker or a plain VPS deploy (`npm run start`
// works fine there) — only for cPanel/Passenger hosting.

const { createServer } = require("http");
const next = require("next");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

const port = process.env.PORT || 3000;

app.prepare().then(() => {
  createServer((req, res) => {
    handle(req, res);
  }).listen(port, (err) => {
    if (err) throw err;
    console.log(`> Ready on port ${port}`);
  });
});
