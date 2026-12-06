import { db } from '../db/index.ts';
import { notifications } from '../db/schema.ts';

export async function dispatchNotification(params: {
  userId?: number | null;
  orderId?: number | null;
  type: 'order_confirmation' | 'order_status' | 'email_verification' | 'password_reset';
  recipientEmail: string;
  subject: string;
  message: string;
}) {
  let deliveryStatus = 'logged';
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim() || 'orders@1000hills.rw';

  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.recipientEmail],
          subject: params.subject,
          text: params.message,
        }),
      });
      deliveryStatus = resp.ok ? 'sent' : 'failed';
    } catch (err) {
      console.error('Email dispatch error:', err);
      deliveryStatus = 'failed';
    }
  }

  try {
    const rows = await db
      .insert(notifications)
      .values({
        userId: params.userId ?? null,
        orderId: params.orderId ?? null,
        type: params.type,
        channel: 'email',
        recipientEmail: params.recipientEmail.trim().toLowerCase(),
        subject: params.subject,
        message: params.message,
        status: deliveryStatus,
      })
      .returning();
    return rows[0];
  } catch (err) {
    console.error('Failed to record notification:', err);
    return null;
  }
}
