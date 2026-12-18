export const TELEGRAM_BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT ?? "WL_Predictor_Bot";
export const TELEGRAM_URL = `https://t.me/${TELEGRAM_BOT}`;

/** Shown on the privacy page as the contact for privacy requests. Optional: set NEXT_PUBLIC_CONTACT_EMAIL. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || null;
