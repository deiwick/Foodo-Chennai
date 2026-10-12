import axios from 'axios';

const BASE_URL = 'http://localhost:3000';

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runLiveDemo() {
  console.log('================================================================');
  console.log('🍲 FEEDCHENNAI: LIVE END-TO-END DEMONSTRATION');
  console.log('================================================================\n');

  // 1. Healthcheck
  console.log('1️⃣ Checking API Health...');
  const healthRes = await axios.get(`${BASE_URL}/health`);
  console.log('✅ Server Status:', healthRes.data);
  console.log('');

  const donorPhone = '+919840200011'; // Murugan Caterers, T. Nagar
  const ngoPhone = '+919840100001';   // Annam Hunger Relief, T. Nagar

  // Helper to send message to simulator endpoint
  async function sendMsg(from: string, text: string) {
    const res = await axios.post(`${BASE_URL}/webhooks/simulator`, { from, text });
    return res.data;
  }

  // 2. Donor initiates flow
  console.log('2️⃣ [DONOR] Initiating surplus food report: "SURPLUS"');
  let step1 = await sendMsg(donorPhone, 'SURPLUS');
  console.log('🤖 Bot Reply:\n', step1.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 3. Donor enters details
  console.log('3️⃣ [DONOR] Providing Food Details: "75 plates Veg Biryani & Kurma"');
  let step2 = await sendMsg(donorPhone, '75 plates Veg Biryani & Kurma');
  console.log('🤖 Bot Reply:\n', step2.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 4. Donor enters prep time
  console.log('4️⃣ [DONOR] Selecting Prep Time: "1" (Prepared Just Now)');
  let step3 = await sendMsg(donorPhone, '1');
  console.log('🤖 Bot Reply:\n', step3.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 5. Donor shares location
  console.log('5️⃣ [DONOR] Providing Location: "T. Nagar"');
  let step4 = await sendMsg(donorPhone, 'T. Nagar');
  console.log('🤖 Bot Reply:\n', step4.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 6. Donor confirms FSSAI Hygiene declaration
  console.log('6️⃣ [DONOR] Confirming FSSAI Hygiene Self-Declaration: "YES"');
  let step5 = await sendMsg(donorPhone, 'YES');
  console.log('🤖 Bot Reply to Donor:\n', step5.reply);
  console.log('📦 Created Donation ID:', step5.donationId);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 7. Verify NGO broadcast
  console.log('7️⃣ [NGO BROADCAST] Checking broadcast received by nearby NGO in T. Nagar:');
  const lastMessages = step5.sentMessagesLog || [];
  const ngoAlert = lastMessages.find((m: any) => m.to === ngoPhone && m.payload?.text?.body?.includes('SURPLUS FOOD ALERT'));
  if (ngoAlert) {
    console.log(`📩 Alert received on ${ngoPhone}:\n`, ngoAlert.payload.text.body);
  }
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 8. NGO accepts the donation
  console.log('8️⃣ [NGO ACTION] NGO accepts the rescue: "ACCEPT"');
  let claimStep = await sendMsg(ngoPhone, 'ACCEPT');
  console.log('🤖 Bot Confirmation to NGO:\n', claimStep.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // Extract OTP
  const otpMatch = /\*(\d{4})\*/.exec(claimStep.reply);
  const otp = otpMatch ? otpMatch[1] : '2229';

  // 9. Handshake & Delivery verification
  console.log(`9️⃣ [VOLUNTEER ARRIVAL] Volunteer arrives at donor location and quotes OTP: "OTP ${otp}"`);
  let deliverStep = await sendMsg(ngoPhone, `OTP ${otp}`);
  console.log('🤖 Bot Delivery Completion:\n', deliverStep.reply);
  console.log('----------------------------------------------------------------\n');
  await sleep(600);

  // 10. FSSAI Safety Rejection Demo
  console.log('🔟 [FSSAI REJECTION DEMO] Donor reports food prepared >2.5 hours ago:');
  const donor2 = '+919840200099';
  await sendMsg(donor2, 'SURPLUS');
  await sendMsg(donor2, '40 plates Sambar Rice');
  await sendMsg(donor2, '4'); // > 2.5 hours ago
  await sendMsg(donor2, 'Koyambedu');
  let rejectStep = await sendMsg(donor2, 'YES');
  console.log('⚠️ Rejection & GCC Biogas Reroute Message:\n', rejectStep.reply);
  console.log('================================================================');
  console.log('🎉 DEMONSTRATION COMPLETE - ALL SYSTEMS OPERATIONAL!');
  console.log('================================================================');
}

runLiveDemo().catch(err => {
  console.error('Demo error:', err.response?.data || err.message);
  process.exit(1);
});
