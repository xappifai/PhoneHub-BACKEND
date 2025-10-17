const nodemailer = require('nodemailer');

let transporter;

function buildTransporter() {
  try {
    if (process.env.SMTP_HOST && process.env.SMTP_USER) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    } else {
      // Fallback to ethereal mock if creds not provided
      transporter = nodemailer.createTransport({
        jsonTransport: true,
      });
    }
  } catch (e) {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
}

buildTransporter();

async function sendEmail({ email, subject, html }) {
  const from = `${process.env.FROM_NAME || 'VendorHub'} <${process.env.FROM_EMAIL || 'no-reply@vendorhub.local'}>`;
  const msg = { from, to: email, subject, html };
  const info = await transporter.sendMail(msg);
  // If using jsonTransport, log to console so devs can see the "email"
  if (transporter.options && transporter.options.jsonTransport) {
    // eslint-disable-next-line no-console
    console.log('[EmailService] Mock email:', JSON.stringify(info.message, null, 2));
  }
  return info;
}

module.exports = {
  sendEmail,
};
