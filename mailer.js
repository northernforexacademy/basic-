function createMailer({ emailApiKey, emailFrom }) {
  return {
    async send(to, subject, text) {
      if (!emailApiKey || !emailFrom) return; // dashboard notice is still saved
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${emailApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: emailFrom, to, subject, text }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Email service returned ${res.status}`);
    },
  };
}
module.exports = { createMailer };
