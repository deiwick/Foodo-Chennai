import { Router, Request, Response } from 'express';
import { CONFIG } from '../config';
import { WhatsAppService } from '../services/whatsapp';

export const webhookRouter = Router();

/**
 * Meta Webhook Verification Endpoint (GET)
 * Meta calls this when you configure your Webhook URL in Meta Developer Portal
 */
webhookRouter.get('/whatsapp', (req: Request, res: Response): void => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === CONFIG.WHATSAPP_VERIFY_TOKEN) {
      console.log('[Meta Webhook] Verified successfully with token');
      res.status(200).send(challenge);
      return;
    } else {
      console.warn('[Meta Webhook] Verification token mismatch');
      res.sendStatus(403);
      return;
    }
  }

  res.sendStatus(400);
});

/**
 * Meta Cloud API Incoming Messages & Events Webhook (POST)
 */
webhookRouter.post('/whatsapp', async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body;

    // Fast 200 OK acknowledgment to Meta API to avoid webhook timeout & retries
    res.status(200).send('EVENT_RECEIVED');

    if (body.object === 'whatsapp_business_account' || body.entry) {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const value = change.value;
          if (value?.messages && value.messages.length > 0) {
            const message = value.messages[0];
            const sender = message.from;

            let text = '';
            let buttonId: string | undefined;
            let location: any;

            if (message.type === 'text') {
              text = message.text.body;
            } else if (message.type === 'interactive') {
              if (message.interactive.type === 'button_reply') {
                buttonId = message.interactive.button_reply.id;
                text = message.interactive.button_reply.title;
              } else if (message.interactive.type === 'list_reply') {
                buttonId = message.interactive.list_reply.id;
                text = message.interactive.list_reply.title;
              }
            } else if (message.type === 'button') {
              buttonId = message.button.payload;
              text = message.button.text;
            } else if (message.type === 'location') {
              location = {
                latitude: message.location.latitude,
                longitude: message.location.longitude,
                name: message.location.name,
                address: message.location.address
              };
            }

            // Process message in FeedChennai bot state machine
            await WhatsAppService.handleIncomingMessage({
              from: sender,
              text,
              buttonId,
              location
            });
          }
        }
      }
    }
  } catch (error) {
    console.error('[Meta Webhook] Error processing event:', error);
  }
});

/**
 * Simulator Endpoint for direct local testing / Web UI / Postman / Tests
 */
webhookRouter.post('/simulator', async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, text, buttonId, location } = req.body;

    if (!from) {
      res.status(400).json({ error: 'Sender phone number is required' });
      return;
    }

    const result = await WhatsAppService.handleIncomingMessage({
      from,
      text,
      buttonId,
      location
    });

    res.json({
      success: true,
      handled: result.handled,
      reply: result.reply,
      donationId: result.donationId,
      sentMessagesLog: WhatsAppService.sentMessagesLog.slice(-5)
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
