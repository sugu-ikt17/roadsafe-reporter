# 🛣️ RoadSafe Reporter – Smart City Pothole Reporting System

A crowdsourced road hazard reporting system where **citizens report potholes and road damage** using a mobile-friendly web application, and **government authorities monitor and manage** these reports through a real-time admin dashboard.

Both applications are connected to the same **Supabase** backend for seamless real-time data synchronization.

---

## ✨ Features

### 📱 Citizen App
- Report road hazards (Pothole, Broken Road, Waterlogging, Debris, Accident)
- Upload photo evidence using camera or file upload
- Automatic GPS location detection
- Interactive hazard map with all reported issues
- Track your submitted reports and their status
- Real-time notifications when report status changes
- User registration and authentication

### 🏛️ Government Dashboard
- Real-time statistics (Total / Pending / In Progress / Fixed)
- Filterable reports table with image preview
- Inline status management (Pending → In Progress → Fixed)
- Detailed report view with full-size image and GPS mini-map
- Interactive Leaflet map with color-coded markers
- Automatic citizen notifications on status updates
- Live data via Supabase real-time subscriptions

---

## 🛠️ Technology Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19 + TypeScript + Vite |
| **Styling** | TailwindCSS 4 |
| **Backend** | Supabase (PostgreSQL Database, Storage, Realtime) |
| **Maps** | Leaflet + OpenStreetMap |
| **Gov Dashboard** | Standalone HTML + TailwindCSS CDN + Supabase JS |
| **Icons** | Lucide React |

---

## 📁 Project Structure

```
road-project/
├── public/
│   └── gov-dashboard.html      # Government admin dashboard
├── src/
│   ├── pages/
│   │   ├── HomePage.tsx         # Dashboard with stats
│   │   ├── MapPage.tsx          # Interactive hazard map
│   │   ├── ReportPage.tsx       # Submit hazard report
│   │   ├── MyReportsPage.tsx    # User's submitted reports
│   │   ├── NotificationsPage.tsx# Real-time notifications
│   │   ├── ProfilePage.tsx      # User profile
│   │   └── LoginPage.tsx        # Authentication
│   ├── supabaseClient.ts        # Supabase client config
│   ├── store.ts                 # Data operations
│   ├── types.ts                 # TypeScript interfaces
│   ├── App.tsx                  # Main app with routing
│   └── index.css                # Global styles
├── .env                         # Environment variables (not committed)
├── package.json
├── vite.config.ts
└── README.md
```

---

## 🚀 How to Run

### Prerequisites
- Node.js 18+
- A [Supabase](https://supabase.com) project

### 1. Clone the repository
```bash
git clone https://github.com/YOUR_USERNAME/roadsafe-reporter.git
cd roadsafe-reporter
```

### 2. Install dependencies
```bash
npm install
```

### 3. Set up environment variables

Create a `.env` file in the root directory:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 4. Set up Supabase tables

Run this SQL in your Supabase SQL Editor:

```sql
CREATE TABLE pothole_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  hazard_type TEXT NOT NULL,
  description TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  image_url TEXT,
  status TEXT DEFAULT 'Pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE users (
  user_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  password TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  report_id TEXT,
  message TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

Also create a **Storage bucket** named `potholes` in Supabase Storage.

### 5. Start the development server
```bash
npm run dev
```

### 6. Access the applications

| App | URL |
|-----|-----|
| 📱 Citizen App | `http://localhost:5173/` |
| 🏛️ Gov Dashboard | `http://localhost:5173/gov-dashboard.html` |

To access from mobile on the same WiFi:
```
http://YOUR_IP:5173/
```

---

## 🎯 Demo Flow (Hackathon)

```
1️⃣ Citizen opens the app and registers
2️⃣ Citizen reports a pothole with photo + GPS location
3️⃣ Data is stored in Supabase (database + image storage)
4️⃣ Government dashboard displays the report in real-time
5️⃣ Admin updates status: Pending → In Progress → Fixed
6️⃣ Citizen receives a notification about the status change
```

---

## 📸 Screenshots

### Citizen App
- Home page with statistics and quick actions
- Report hazard with camera capture and GPS
- Interactive map with all reported hazards

### Government Dashboard
- Professional dark blue theme with real-time stats
- Filterable reports table with View Details
- Detail modal with full image, GPS mini-map, and status update

---

## 👥 Team

Built for Smart City Hackathon 2026

---

## 📝 License

This project is for educational and hackathon demonstration purposes.
