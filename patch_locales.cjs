const fs = require('fs');
const path = require('path');

const taPath = path.join(__dirname, 'src', 'locales', 'ta.json');
const taData = JSON.parse(fs.readFileSync(taPath, 'utf8'));

taData.dashboard = {
  ...taData.dashboard,
  patient_portal: "நியூரோஃப்ளெக்ஸ் நோயாளி தளம்",
  hello: "வணக்கம், ",
  assigned_clinician: "ஒதுக்கப்பட்ட மருத்துவர்:",
  start_session: "பயிற்சியைத் தொடங்கு",
  start_session_now: "இப்போதே தொடங்கு",
  welcome_new: "வரவேற்கிறோம்! நீங்கள் இன்னும் உங்கள் முதல் மறுவாழ்வு அமர்வை முடிக்கவில்லை."
};

taData.navbar = {
  ...taData.navbar,
  platform: "பக்கவாத மீட்பு தளம்",
  text_size: "உரை அளவு:",
  sign_out: "வெளியேறு",
  sign_in: "உள்நுழைக",
  get_started: "தொடங்கு",
  patient: "நோயாளி",
  clinician: "மருத்துவர்"
}

fs.writeFileSync(taPath, JSON.stringify(taData, null, 2));

const hiPath = path.join(__dirname, 'src', 'locales', 'hi.json');
const hiData = JSON.parse(fs.readFileSync(hiPath, 'utf8'));
hiData.dashboard = {
  ...hiData.dashboard,
  patient_portal: "न्यूरोफ्लेक्स मरीज पोर्टल",
  hello: "नमस्ते, ",
  assigned_clinician: "सौंपा गया डॉक्टर:",
  start_session: "व्यायाम शुरू करें",
  start_session_now: "अभी शुरू करें",
  welcome_new: "स्वागत है! आपने अभी तक अपना पहला रिहैब सत्र पूरा नहीं किया है।"
};
hiData.navbar = {
  ...hiData.navbar,
  platform: "स्ट्रोक रिकवरी प्लेटफार्म",
  text_size: "टेक्स्ट का आकार:",
  sign_out: "साइन आउट",
  sign_in: "साइन इन",
  get_started: "शुरू करें",
  patient: "मरीज",
  clinician: "क्लिनिशियन"
}
fs.writeFileSync(hiPath, JSON.stringify(hiData, null, 2));

console.log('Locales updated for demo.');
