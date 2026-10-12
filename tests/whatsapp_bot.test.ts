import { describe, it, expect, beforeEach } from 'vitest';
import { WhatsAppService } from '../src/services/whatsapp';
import { db } from '../src/db/client';

describe('WhatsApp Bot Automated Workflow & Webhook Processing', () => {
  const donorPhone = '+919840200011';
  const ngoPhone = '+919840100001';

  beforeEach(() => {
    db.memory.seedDefaults();
    WhatsAppService.resetSessions();
  });

  it('should complete the end-to-end Donor -> NGO -> OTP Delivery lifecycle', async () => {
    // 1. Donor starts flow with "SURPLUS"
    const step1 = await WhatsAppService.handleIncomingMessage({
      from: donorPhone,
      text: 'SURPLUS'
    });
    expect(step1.handled).toBe(true);
    expect(step1.reply).toContain('Step 1/4');
    expect(step1.reply).toContain('food details');

    // 2. Donor provides food details
    const step2 = await WhatsAppService.handleIncomingMessage({
      from: donorPhone,
      text: '50 plates Veg Biryani'
    });
    expect(step2.handled).toBe(true);
    expect(step2.reply).toContain('50 servings (VEG)');
    expect(step2.reply).toContain('Step 2/4');

    // 3. Donor chooses prep time (1: Just Now)
    const step3 = await WhatsAppService.handleIncomingMessage({
      from: donorPhone,
      text: '1'
    });
    expect(step3.handled).toBe(true);
    expect(step3.reply).toContain('Step 3/4');
    expect(step3.reply).toContain('Where is the food located?');

    // 4. Donor sends location ("T. Nagar")
    const step4 = await WhatsAppService.handleIncomingMessage({
      from: donorPhone,
      text: 'T. Nagar'
    });
    expect(step4.handled).toBe(true);
    expect(step4.reply).toContain('Step 4/4');
    expect(step4.reply).toContain('FSSAI Safety Self-Declaration');

    // 5. Donor confirms hygiene self-declaration ("YES")
    const step5 = await WhatsAppService.handleIncomingMessage({
      from: donorPhone,
      text: 'YES'
    });
    expect(step5.handled).toBe(true);
    expect(step5.reply).toContain('Surplus Food Rescue Broadcasted');
    expect(step5.reply).toContain('Pickup OTP');
    expect(step5.donationId).toBeDefined();

    const createdDonationId = step5.donationId!;
    const savedDonation = await db.memory.getDonationById(createdDonationId);
    expect(savedDonation).toBeDefined();
    expect(savedDonation?.status).toBe('PENDING');
    expect(savedDonation?.quantity_servings).toBe(50);
    expect(savedDonation?.verification_otp).toHaveLength(4);

    // Verify broadcast message sent to nearby NGO
    const ngoBroadcast = WhatsAppService.sentMessagesLog.find(
      m => m.to === ngoPhone && m.payload.text?.body?.includes('SURPLUS FOOD ALERT')
    );
    expect(ngoBroadcast).toBeDefined();
    expect(ngoBroadcast?.payload.text.body).toContain('50 Servings VEG');

    // 6. NGO replies "ACCEPT" to claim the batch
    const claimRes = await WhatsAppService.handleIncomingMessage({
      from: ngoPhone,
      text: 'ACCEPT'
    });
    expect(claimRes.handled).toBe(true);
    expect(claimRes.reply).toContain('Donation Claim Confirmed');
    expect(claimRes.reply).toContain(savedDonation!.verification_otp);

    // Verify donation is now marked ACCEPTED
    const acceptedDonation = await db.memory.getDonationById(createdDonationId);
    expect(acceptedDonation?.status).toBe('ACCEPTED');

    // 7. NGO arrives at donor and sends the 4-digit OTP
    const otpRes = await WhatsAppService.handleIncomingMessage({
      from: ngoPhone,
      text: `OTP ${savedDonation!.verification_otp}`
    });
    expect(otpRes.handled).toBe(true);
    expect(otpRes.reply).toContain('Food Rescue Successfully Completed');

    // Verify final status in DB is DELIVERED
    const deliveredDonation = await db.memory.getDonationById(createdDonationId);
    expect(deliveredDonation?.status).toBe('DELIVERED');
  });

  it('should reject food prepared >2.5 hours ago and offer Chennai compost reroute', async () => {
    // 1. SURPLUS
    await WhatsAppService.handleIncomingMessage({ from: donorPhone, text: 'SURPLUS' });
    // 2. Details
    await WhatsAppService.handleIncomingMessage({ from: donorPhone, text: '100 meals Lemon Rice' });
    // 3. Prep Time: 4 (> 2.5 hours ago)
    await WhatsAppService.handleIncomingMessage({ from: donorPhone, text: '4' });
    // 4. Location: T. Nagar
    await WhatsAppService.handleIncomingMessage({ from: donorPhone, text: 'T. Nagar' });
    // 5. Declaration: YES
    const finalStep = await WhatsAppService.handleIncomingMessage({ from: donorPhone, text: 'YES' });

    expect(finalStep.handled).toBe(true);
    expect(finalStep.reply).toContain('FSSAI Food Safety Notice');
    expect(finalStep.reply).toContain('Zero-Waste Composting & Bio-Gas Reroute');
    expect(finalStep.reply).toContain('GCC Bio-Resource Facility');
  });
});
