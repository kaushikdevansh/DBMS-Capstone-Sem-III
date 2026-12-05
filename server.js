require('dotenv').config();
const http = require('http');
const connectDB = require('./src/config/db');
const app = require('./src/app');
const initSockets = require('./src/sockets');

const server = http.createServer(app);
initSockets(server);

const start = async () => {
  await connectDB();
  const port = process.env.PORT || 5000;
  server.listen(port, () => console.log(`Server running on port ${port}`));
};

start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
