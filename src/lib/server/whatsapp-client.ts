import "server-only";
import { SendWhatsAppMessageCommand, SocialMessagingClient } from "@aws-sdk/client-socialmessaging";

const client = new SocialMessagingClient({});

async function send(to: string, content: object): Promise<void> {
  const originationPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!originationPhoneNumberId) throw new Error("WHATSAPP_PHONE_NUMBER_ID is not set");
  const message = { messaging_product: "whatsapp", recipient_type: "individual", to: `+${to}`, ...content };
  await client.send(new SendWhatsAppMessageCommand({
    originationPhoneNumberId, metaApiVersion: process.env.WHATSAPP_API_VERSION ?? "v23.0", message: new TextEncoder().encode(JSON.stringify(message)),
  }));
}

/** Free text, which WhatsApp allows only within 24 hours of the person's last message. */
export const sendText = (to: string, body: string) => send(to, { type: "text", text: { body } });

/** The approved "heat_alert" template: {{1}} place, {{2}} feels-like temperature, {{3}} what to do. */
export const sendHeatAlert = (to: string, place: string, feelsLike: number, advice: string) =>
  send(to, {
    type: "template",
    template: {
      name: process.env.WHATSAPP_TEMPLATE ?? "heat_alert",
      language: { code: "en" },
      components: [{ type: "body", parameters: [place, `${feelsLike}°C`, advice].map((text) => ({ type: "text", text })) }],
    },
  });
