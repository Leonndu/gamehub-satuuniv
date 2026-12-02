// CommonJS imports are required for the Node.js custom server entry point.
/* eslint-disable @typescript-eslint/no-require-imports */
const { createServer } = require("http");
const next = require("next");

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = process.env.PORT || 8080;
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || `${hostname}:${port}`}`);

      if (url.pathname === "/a") {
        await app.render(req, res, "/a", Object.fromEntries(url.searchParams));
      } else if (url.pathname === "/b") {
        await app.render(req, res, "/b", Object.fromEntries(url.searchParams));
      } else {
        await handle(req, res);
      }
    } catch (err) {
      console.error("Error occurred handling", req.url, err);
      res.statusCode = 500;
      res.end("internal server error");
    }
  }).listen(port, (err) => {
    if (err) throw err;
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});