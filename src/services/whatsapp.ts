import axios from 'axios';
import { CONFIG } from '../config';
import { GeoLocation, FoodType, MealCategory, FoodDonation, User } from '../types';
import { db } from '../db/client';
import { evaluateFSSAISafety, formatCompostRerouteMessage } from './fssai';
import { MatchingService } from './matching';
import { CHENNAI_LOCATIONS } from '../utils/mock_data';

export interface DonorSession {
  step: 'AWAITING_DETAILS' | 'AWAITING_PREP_TIME' | 'AWAITING_LOCATION' | 'AWAITING_DECLARATION';
  foodDetails?: string;
  foodType?: FoodType;
  mealCategory?: MealCategory;
  servings?: number;
  prepTimestamp?: Date;
  location?: GeoLocation;
  pickupAddress?: string;
  lastActive: number;
}

export class WhatsAppService {
  // Session tracking for multi-step conversations (Donor & NGO)
  private static donorSessions: Map<string, DonorSession> = new Map();
  // Mapping of recipient phone to the latest active broadcast donation ID they received
  private static recipientActiveOffers: Map<string, string> = new Map();
  // Mapping of active pickup sessions (awaiting OTP)
  private static pendingPickups: Map<string, string> = new Map(); // phone -> donationId
  // Outgoing messages store for testing and simulator verification
  public static sentMessagesLog: Array<{ to: string; payload: any; timestamp: string }> = [];

  /**
   * Sends a message via Meta Cloud API or logs it in mock/test mode
   */
  static async sendMessage(to: string, messageBody: string): Promise<boolean> {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to.replace('+', ''),
      type: 'text',
      text: { body: messageBody }
    };

    this.sentMessagesLog.push({ to, payload, timestamp: new Date().toISOString() });

    // If real WhatsApp token and phone number ID are provided, make actual HTTP call to Meta Cloud API
    if (CONFIG.WHATSAPP_TOKEN && CONFIG.WHATSAPP_TOKEN !== 'MOCK_TOKEN' && CONFIG.WHATSAPP_PHONE_NUMBER_ID !== 'MOCK_PHONE_ID') {
      try {
        await axios.post(
          `https://graph.facebook.com/v21.0/${CONFIG.WHATSAPP_PHONE_NUMBER_ID}/messages`,
          payload,
          {
            headers: {
              Authorization: `Bearer ${CONFIG.WHATSAPP_TOKEN}`,
              'Content-Type': 'application/json'
            }
          }
        );
        return true;
      } catch (err: any) {
        console.error('[WhatsAppService] Error sending Meta WhatsApp message:', err.response?.data || err.message);
        return false;
      }
    } else {
      console.log(`[WhatsAppService -> ${to}]:\n${messageBody}\n-----------------------------------`);
      return true;
    }
  }

  /**
   * Sends an interactive button template
   */
  static async sendInteractiveButtons(
    to: string,
    bodyText: string,
    buttons: Array<{ id: string; title: string }>
  ): Promise<boolean> {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to.replace('+', ''),
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: bodyText },
        action: {
          buttons: buttons.map(b => ({
            type: 'reply',
            reply: { id: b.id, title: b.title }
          }))
        }
      }
    };

    this.sentMessagesLog.push({ to, payload, timestamp: new Date().toISOString() });

    if (CONFIG.WHATSAPP_TOKEN && CONFIG.WHATSAPP_TOKEN !== 'MOCK_TOKEN' && CONFIG.WHATSAPP_PHONE_NUMBER_ID !== 'MOCK_PHONE_ID') {
      try {
        await axios.post(
          `https://graph.facebook.com/v21.0/${CONFIG.WHATSAPP_PHONE_NUMBER_ID}/messages`,
          payload,
          {
            headers: {
              Authorization: `Bearer ${CONFIG.WHATSAPP_TOKEN}`,
              'Content-Type': 'application/json'
            }
          }
        );
        return true;
      } catch (err: any) {
        console.error('[WhatsAppService] Error sending interactive buttons:', err.response?.data || err.message);
        return false;
      }
    } else {
      const buttonTitles = buttons.map(b => `[${b.title}]`).join(' ');
      console.log(`[WhatsAppService Interactive -> ${to}]:\n${bodyText}\nButtons: ${buttonTitles}\n-----------------------------------`);
      return true;
    }
  }

  /**
   * Main webhook processor handling incoming WhatsApp messages & interactive clicks
   */
  static async handleIncomingMessage(incoming: {
    from: string;
    text?: string;
    buttonId?: string;
    location?: GeoLocation & { address?: string; name?: string };
  }): Promise<{ handled: boolean; reply: string; donationId?: string }> {
    const sender = incoming.from.startsWith('+') ? incoming.from : `+${incoming.from}`;
    const rawText = (incoming.text || incoming.buttonId || '').trim();
    const upperText = rawText.toUpperCase();

    // Check if the user is entering an OTP for delivery confirmation
    const isOtpPattern = /^(?:OTP\s*)?(\d{4})$/i.exec(rawText);
    const pendingOfferDonationId = this.recipientActiveOffers.get(sender);
    const activePickupDonationId = this.pendingPickups.get(sender);

    // 1. NGO CLAIMS DONATION: Reply "1" or "ACCEPT" or button "CLAIM_DONATION"
    if ((upperText === '1' || upperText === 'ACCEPT' || upperText.startsWith('ACCEPT_') || upperText === 'CLAIM_DONATION') && pendingOfferDonationId) {
      const donationId = pendingOfferDonationId;
      const claimResult = await MatchingService.claimDonationAtomic(donationId, sender);

      if (!claimResult.success) {
        const errorMsg = `❌ *Unable to Claim Donation*\n${claimResult.error || 'This batch has already been claimed by another organization or expired.'}`;
        await this.sendMessage(sender, errorMsg);
        return { handled: true, reply: errorMsg };
      }

      const donation = claimResult.donation!;
      this.pendingPickups.set(sender, donationId);
      this.recipientActiveOffers.delete(sender);

      const donorUser = await db.memory.findUserByPhone(donation.donor_id) || {
        phone_number: '+919840200011',
        name: 'Donor'
      };

      const confirmationMsg = 
        `🎉 *Donation Claim Confirmed!*\n\n` +
        `📦 *Item:* ${donation.quantity_servings} Servings (${donation.food_type})\n` +
        `📍 *Pickup Address:* ${donation.pickup_address}\n` +
        `🗺️ *Map:* https://www.google.com/maps?q=${donation.location.latitude},${donation.location.longitude}\n` +
        `📞 *Donor Contact:* ${donorUser.phone_number} (${donorUser.name})\n` +
        `🔑 *Pickup Verification OTP:* *${donation.verification_otp}*\n\n` +
        `⚠️ *Important:* Please pick up food within 45 minutes to adhere to FSSAI guidelines. Upon arrival, quote the OTP or reply here with *OTP ${donation.verification_otp}* to mark as delivered.`;

      await this.sendMessage(sender, confirmationMsg);

      // Notify Donor that an NGO has accepted
      await this.sendMessage(
        donorUser.phone_number,
        `✅ *Good news!* An NGO volunteer (${sender}) has claimed your surplus food (${donation.quantity_servings} servings). They are en route to: ${donation.pickup_address}.`
      );

      return { handled: true, reply: confirmationMsg, donationId };
    }

    // 2. NGO / DONOR VERIFIES OTP: Reply "OTP 1234" or 4 digits
    if (isOtpPattern && (activePickupDonationId || pendingOfferDonationId)) {
      const targetDonationId = activePickupDonationId || pendingOfferDonationId!;
      const otpCandidate = isOtpPattern[1];

      const verifyRes = await MatchingService.verifyDeliveryOtp(targetDonationId, otpCandidate);

      if (verifyRes.success) {
        this.pendingPickups.delete(sender);
        const successMsg = 
          `🌟 *Food Rescue Successfully Completed!*\n\n` +
          `Thank you for delivering surplus food safely under FSSAI safety norms. Together we nourish Chennai without waste! 💚`;
        await this.sendMessage(sender, successMsg);
        return { handled: true, reply: successMsg, donationId: targetDonationId };
      } else {
        const errorMsg = `⚠️ *OTP Verification Failed*: ${verifyRes.error}. Please check the 4-digit code provided by the donor.`;
        await this.sendMessage(sender, errorMsg);
        return { handled: true, reply: errorMsg };
      }
    }

    // 3. DONOR ONBOARDING & RESCUE FLOW
    let session = this.donorSessions.get(sender);

    // Initial Trigger: "SURPLUS", "SHARE FOOD", "DONATE", "HI", "START"
    if (upperText === 'SURPLUS' || upperText === 'SHARE FOOD' || upperText === 'DONATE') {
      this.donorSessions.set(sender, {
        step: 'AWAITING_DETAILS',
        lastActive: Date.now()
      });

      const prompt1 = 
        `👋 *Welcome to FeedChennai Surplus Food Rescue!*\n\n` +
        `Let's quickly list your excess edible food so nearby verified shelters can collect it.\n\n` +
        `📝 *Step 1/4:* Please enter food details and servings.\n` +
        `_Example: "50 plates Veg Biryani" or "30 meals Chapati & Kurma"_`;

      await this.sendMessage(sender, prompt1);
      return { handled: true, reply: prompt1 };
    }

    if (!session) {
      const defaultGreeting = 
        `Vanakkam! 🍛 *FeedChennai* connects surplus food from weddings, caterers & restaurants to verified NGOs within 5 km.\n\n` +
        `To report surplus food, reply with *SURPLUS*.\n` +
        `If you are an NGO responding to an alert, reply *ACCEPT* or send the 4-digit OTP.`;
      await this.sendMessage(sender, defaultGreeting);
      return { handled: true, reply: defaultGreeting };
    }

    // Step 1: Awaiting Food Details
    if (session.step === 'AWAITING_DETAILS') {
      const details = rawText;
      let servings = 25;
      const countMatch = /(\d+)\s*(?:plates|servings|meals|people|pax|kg)?/i.exec(details);
      if (countMatch) {
        servings = parseInt(countMatch[1], 10);
      }

      let foodType: FoodType = 'VEG';
      if (/chicken|mutton|egg|fish|non[\s-]?veg/i.test(details)) {
        foodType = 'NON_VEG';
      }

      session.foodDetails = details;
      session.servings = servings;
      session.foodType = foodType;
      session.mealCategory = 'COOKED_GRAVY';
      session.step = 'AWAITING_PREP_TIME';

      const prompt2 = 
        `✅ Got it: *${servings} servings (${foodType})*.\n\n` +
        `⏱️ *Step 2/4: When was the food prepared?*\n` +
        `Reply with one of the following numbers:\n` +
        `1️⃣ Just Now (within 30 mins)\n` +
        `2️⃣ 1 Hour Ago\n` +
        `3️⃣ 2 Hours Ago\n` +
        `4️⃣ More than 2.5 Hours Ago`;

      await this.sendInteractiveButtons(sender, prompt2, [
        { id: 'PREP_JUST_NOW', title: 'Just Now' },
        { id: 'PREP_1_HR', title: '1 Hour Ago' },
        { id: 'PREP_2_HR', title: '2 Hours Ago' }
      ]);
      return { handled: true, reply: prompt2 };
    }

    // Step 2: Awaiting Prep Time
    if (session.step === 'AWAITING_PREP_TIME') {
      let minutesAgo = 0;
      if (upperText === '1' || upperText === 'PREP_JUST_NOW' || upperText.includes('JUST NOW')) {
        minutesAgo = 20;
      } else if (upperText === '2' || upperText === 'PREP_1_HR' || upperText.includes('1 HOUR')) {
        minutesAgo = 60;
      } else if (upperText === '3' || upperText === 'PREP_2_HR' || upperText.includes('2 HOUR') || upperText.includes('2 HOURS')) {
        minutesAgo = 120;
      } else if (upperText === '4' || upperText.includes('MORE')) {
        minutesAgo = 160;
      } else {
        minutesAgo = 30; // default safe fallback
      }

      session.prepTimestamp = new Date(Date.now() - minutesAgo * 60 * 1000);
      session.step = 'AWAITING_LOCATION';

      const prompt3 = 
        `📍 *Step 3/4: Where is the food located?*\n\n` +
        `You can:\n` +
        `• *Share your WhatsApp Live Location* 📎\n` +
        `• Or type your Chennai neighborhood/pincode (e.g. "T. Nagar", "Velachery", "Adyar", "Anna Nagar", "600017")`;

      await this.sendMessage(sender, prompt3);
      return { handled: true, reply: prompt3 };
    }

    // Step 3: Awaiting Location
    if (session.step === 'AWAITING_LOCATION') {
      let geo: GeoLocation = CHENNAI_LOCATIONS.TNAGAR.coordinates;
      let addressStr = rawText || 'Chennai Central';

      if (incoming.location) {
        geo = {
          latitude: incoming.location.latitude,
          longitude: incoming.location.longitude
        };
        addressStr = incoming.location.address || incoming.location.name || `${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)}`;
      } else {
        // Geocode via known Chennai neighborhoods
        const cleaned = upperText.replace(/[^A-Z0-9]/g, '');
        if (cleaned.includes('TNAGAR') || cleaned.includes('600017') || cleaned.includes('THYAGARAYA')) {
          geo = CHENNAI_LOCATIONS.TNAGAR.coordinates;
          addressStr = 'T. Nagar, Chennai - 600017';
        } else if (cleaned.includes('GUINDY') || cleaned.includes('600032')) {
          geo = CHENNAI_LOCATIONS.GUINDY.coordinates;
          addressStr = 'Guindy Industrial Estate, Chennai - 600032';
        } else if (cleaned.includes('VELACHERY') || cleaned.includes('600042')) {
          geo = CHENNAI_LOCATIONS.VELACHERY.coordinates;
          addressStr = 'Velachery, Chennai - 600042';
        } else if (cleaned.includes('ADYAR') || cleaned.includes('600020')) {
          geo = CHENNAI_LOCATIONS.ADYAR.coordinates;
          addressStr = 'Adyar, Chennai - 600020';
        } else if (cleaned.includes('KOYAMBEDU') || cleaned.includes('600107')) {
          geo = CHENNAI_LOCATIONS.KOYAMBEDU.coordinates;
          addressStr = 'Koyambedu, Chennai - 600107';
        } else if (cleaned.includes('ANNANAGAR') || cleaned.includes('600040')) {
          geo = CHENNAI_LOCATIONS.ANNANAGAR.coordinates;
          addressStr = 'Anna Nagar, Chennai - 600040';
        } else if (cleaned.includes('KODAMBAKKAM') || cleaned.includes('600024')) {
          geo = CHENNAI_LOCATIONS.KODAMBAKKAM.coordinates;
          addressStr = 'Kodambakkam, Chennai - 600024';
        } else if (cleaned.includes('SHOLINGANALLUR') || cleaned.includes('OMR') || cleaned.includes('600119')) {
          geo = CHENNAI_LOCATIONS.OMR_SHOLINGANALLUR.coordinates;
          addressStr = 'OMR Sholinganallur, Chennai - 600119';
        } else if (cleaned.includes('SAIDAPET') || cleaned.includes('600015')) {
          geo = CHENNAI_LOCATIONS.SAIDAPET.coordinates;
          addressStr = 'Saidapet, Chennai - 600015';
        } else if (cleaned.includes('NEELANKARAI') || cleaned.includes('ECR') || cleaned.includes('600115')) {
          geo = CHENNAI_LOCATIONS.ECR_NEELANKARAI.coordinates;
          addressStr = 'ECR Neelankarai, Chennai - 600115';
        }
      }

      session.location = geo;
      session.pickupAddress = addressStr;
      session.step = 'AWAITING_DECLARATION';

      const prompt4 = 
        `🛡️ *Step 4/4: FSSAI Safety Self-Declaration*\n\n` +
        `To ensure the dignity and health of food recipients, please confirm:\n` +
        `_"I certify this food was prepared hygienically in potable water, stored in food-grade clean vessels, and is wholesome for consumption."_\n\n` +
        `Reply *YES* to confirm and broadcast to nearby NGOs.`;

      await this.sendInteractiveButtons(sender, prompt4, [
        { id: 'DECLARATION_YES', title: 'YES' },
        { id: 'DECLARATION_NO', title: 'NO' }
      ]);
      return { handled: true, reply: prompt4 };
    }

    // Step 4: Awaiting Declaration Confirmation
    if (session.step === 'AWAITING_DECLARATION') {
      if (upperText === 'YES' || upperText === 'DECLARATION_YES' || upperText === 'Y') {
        const prepTimestamp = session.prepTimestamp || new Date(Date.now() - 30 * 60 * 1000);
        const location = session.location || CHENNAI_LOCATIONS.TNAGAR.coordinates;
        const pickupAddress = session.pickupAddress || 'Chennai';

        // COMPLIANCE CHECK: FSSAI 2-3 Hour Rule Engine
        const fssaiCheck = evaluateFSSAISafety(prepTimestamp, location, new Date(), session.mealCategory);

        if (!fssaiCheck.isSafeForDonation) {
          this.donorSessions.delete(sender);
          const rejectionMsg = formatCompostRerouteMessage(fssaiCheck);
          await this.sendMessage(sender, rejectionMsg);
          return { handled: true, reply: rejectionMsg };
        }

        // Generate 4-digit OTP
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        const donationId = `don-${Date.now()}`;

        const newDonation: FoodDonation = {
          id: donationId,
          donor_id: sender,
          food_type: session.foodType || 'VEG',
          meal_category: session.mealCategory || 'COOKED_GRAVY',
          quantity_servings: session.servings || 50,
          prep_timestamp: prepTimestamp.toISOString(),
          safety_expiry_timestamp: fssaiCheck.safetyExpiryTimestamp.toISOString(),
          status: 'PENDING',
          pickup_address: pickupAddress,
          location: location,
          verification_otp: otp,
          created_at: new Date().toISOString()
        };

        // Save to Database
        await db.memory.saveDonation(newDonation);
        this.donorSessions.delete(sender);

        // Find Top 5 Nearby Verified NGOs within 5km PostGIS Radius
        const nearbyRecipients = await MatchingService.findNearbyRecipients(location, CONFIG.MATCHING_RADIUS_METERS, CONFIG.MATCHING_MAX_RECIPIENTS);

        // Broadcast to NGOs
        const remainingMinutes = fssaiCheck.minutesRemaining;
        const hoursPart = Math.floor(remainingMinutes / 60);
        const minsPart = remainingMinutes % 60;
        const expiryFormatted = hoursPart > 0 ? `${hoursPart}h ${minsPart}m` : `${minsPart}m`;

        for (const recipient of nearbyRecipients) {
          this.recipientActiveOffers.set(recipient.phone_number, donationId);
          const alertMsg = 
            `🚨 *SURPLUS FOOD ALERT within ${recipient.distance_km}km!*\n\n` +
            `🍲 *${newDonation.quantity_servings} Servings ${newDonation.food_type}*\n` +
            `📍 *Location:* ${pickupAddress} (~${recipient.distance_km} km away)\n` +
            `⏳ *Safe Expiry:* In ${expiryFormatted}\n\n` +
            `First responder secures the batch.\n` +
            `Reply *1* or *ACCEPT* to claim this rescue!`;

          await this.sendMessage(recipient.phone_number, alertMsg);
        }

        const donorConfirmation = 
          `🎉 *Surplus Food Rescue Broadcasted!*\n\n` +
          `• Servings: ${newDonation.quantity_servings} (${newDonation.food_type})\n` +
          `• Expiry: in ${expiryFormatted}\n` +
          `• Verified NGOs notified nearby: ${nearbyRecipients.length}\n` +
          `• Pickup OTP: *${otp}*\n\n` +
          `You will be notified immediately once a volunteer claims the food. Share the OTP upon physical pickup.`;

        await this.sendMessage(sender, donorConfirmation);
        return { handled: true, reply: donorConfirmation, donationId };
      } else {
        this.donorSessions.delete(sender);
        const cancelMsg = `Listing cancelled. FSSAI hygiene self-declaration is mandatory for food safety.`;
        await this.sendMessage(sender, cancelMsg);
        return { handled: true, reply: cancelMsg };
      }
    }

    return { handled: false, reply: 'Unrecognized state' };
  }

  /**
   * Helper to reset test sessions
   */
  static resetSessions() {
    this.donorSessions.clear();
    this.recipientActiveOffers.clear();
    this.pendingPickups.clear();
    this.sentMessagesLog = [];
  }
}
