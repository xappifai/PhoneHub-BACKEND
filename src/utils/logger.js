const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

class Logger {
  constructor() {
    this.logFile = path.join(logsDir, 'app.log');
    this.errorFile = path.join(logsDir, 'error.log');
  }

  writeToFile(file, message) {
    try {
      fs.appendFileSync(file, message + '\n');
    } catch (error) {
      console.error('Failed to write log:', error);
    }
  }

  info(message, meta = {}) {
    const log = `[INFO] ${new Date().toISOString()} - ${message} ${JSON.stringify(meta)}`;
    console.log(log);
    this.writeToFile(this.logFile, log);
  }

  error(message, meta = {}) {
    const log = `[ERROR] ${new Date().toISOString()} - ${message} ${JSON.stringify(meta)}`;
    console.error(log);
    this.writeToFile(this.errorFile, log);
  }

  warn(message, meta = {}) {
    const log = `[WARN] ${new Date().toISOString()} - ${message} ${JSON.stringify(meta)}`;
    console.warn(log);
    this.writeToFile(this.logFile, log);
  }
}

module.exports = new Logger();

