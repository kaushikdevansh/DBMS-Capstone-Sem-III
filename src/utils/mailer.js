const nodemailer = require('nodemailer');

const live = Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
const transporter = live
  ? nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } })
  : nodemailer.createTransport({ jsonTransport: true });

const sendBookingEmail = async ({ user, booking, show }) => {
  const when = new Date(show.date).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' });
  const info = await transporter.sendMail({
    from: `ShowTime <${process.env.EMAIL_USER || 'no-reply@showtime.local'}>`,
    to: user.email,
    subject: `Booking confirmed: ${show.title} (${booking.reference})`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px">
      <h2>Your tickets are confirmed</h2>
      <p>Hi ${user.name}, your booking is confirmed.</p>
      <table cellpadding="6">
        <tr><td><b>Reference</b></td><td>${booking.reference}</td></tr>
        <tr><td><b>Show</b></td><td>${show.title}</td></tr>
        <tr><td><b>Venue</b></td><td>${show.venue}, ${show.city}</td></tr>
        <tr><td><b>Date</b></td><td>${when}</td></tr>
        <tr><td><b>Seats</b></td><td>${booking.seats.join(', ')}</td></tr>
        <tr><td><b>Amount</b></td><td>₹${booking.amount}</td></tr>
      </table></div>`
  });
  if (!live) console.log('Email (dev transport):', info.message);
};

module.exports = { sendBookingEmail };
