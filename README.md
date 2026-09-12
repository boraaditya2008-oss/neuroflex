# NeuroFlex Tele-Rehabilitation 

NeuroFlex is an advanced, AI-powered tele-rehabilitation platform designed specifically for Post-Stroke Motor Neuro-Rehabilitation. By leveraging on-device computer vision and blockchain-based micropayments, it enables patients to perform prescribed physical therapy exercises from home while clinicians remotely monitor their kinematics and adherence in real-time.

##  Key Features

### For Patients
- **AI Movement Tracking:** Uses your device's webcam and MediaPipe Pose AI to track joint angles, count reps, and ensure proper form (e.g., Target Angle Met, Stable Posture).
- **Gamified Dashboard:** View real-time adherence rates, range-of-motion (ROM) progress charts, and daily exercise prescriptions.
- **Secure Micropayments:** Unlock premium AI movement analysis reports using a Web3 payment gate powered by Algorand Testnet (via Pera Wallet).
- **Direct Messaging:** Securely chat 1-on-1 with your assigned Physical Therapist.

### For Clinicians
- **Real-Time Caseload Monitoring:** View a comprehensive list of assigned patients, their compliance rates, and automated risk alerts.
- **Kinematic Telemetry:** Dive deep into session data to see peak extension angles, compensation flags, and exact rep-by-rep breakdown.
- **Prescription Management:** Remotely prescribe exercises (e.g., Seated Knee Extension, Active Shoulder Raise), target angles, sets, and frequencies.
- **Integrated Scheduling & Chat:** Book telehealth appointments and securely message patients directly from the dashboard.

##  Technology Stack
- **Frontend:** React 18, TypeScript, Vite
- **Styling:** Tailwind CSS, Recharts (for data visualization), Lucide React (icons)
- **AI/Vision:** MediaPipe Tasks Vision (Pose Tracking)
- **Backend/Database:** Supabase (PostgreSQL, Row-Level Security, Authentication)
- **Web3 Payments:** Algorand Testnet, Pera Wallet Connect

##  Getting Started (Local Development)

### Prerequisites
- Node.js (v18 or higher)
- npm or pnpm
- A Supabase Project
- Pera Wallet (for Algorand Testnet testing)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/boraaditya2008-oss/neuroflex.git
   cd neuroflex
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Environment Variables:**
   Copy the example environment file and fill in your Supabase credentials:
   ```bash
   cp .env.example .env
   ```
   Add your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

4. **Run the local development server:**
   ```bash
   npm run dev
   ```
   The app will be running at `http://localhost:5173`.

##  Database Setup (Supabase)
To enable the full functionality (Authentication, Caseloads, Messaging), you must apply the SQL migrations located in the `supabase/migrations/` folder to your Supabase SQL Editor. 

These migrations establish the tables (`profiles`, `patient_profiles`, `sessions`, etc.) and the strictly enforced Row-Level Security (RLS) policies ensuring HIPAA-like data isolation between patients and clinicians.

##  Algorand Payments
To test the movement analysis endpoint:
1. Ensure your Pera Wallet is switched to **Testnet**.
2. Have testnet ALGOs available (can be funded via the Algorand Dispenser).
3. The Vite backend middleware will intercept `/api/rehab/analyze-movement`, issue a `402 Payment Required` challenge, and verify on-chain transactions via the Algonode Indexer.

---
*Built with modern web technologies to make clinical rehabilitation accessible, engaging, and measurable.*
