# NexusPlay — Gaming Café & Esports Lounge Booking System

A 4-day MVP built with **React + TypeScript + Tailwind CSS**, **Spring Boot 3 (Java 21)**, and **MySQL 8**.

## Features Included
- **Auth & Roles:** JWT authentication (`PLAYER` and `ADMIN` roles).
- **Stations Catalog:** PC, PS5, and VR stations with specs, hourly rates, and `AVAILABLE` / `MAINTENANCE` status.
- **30m / 1h / 2h Booking Engine:** Pessimistic DB locking (`SELECT ... FOR UPDATE`) + interval overlap checks to prevent double-bookings.
- **NexusPass Memberships:** `Silver Pass`, `Gold Pass`, and `VIP Pro` tiers with bundled free play hours and percentage discounts.
- **NexusWallet:** Mock wallet balance, quick top-ups, automatic deductions, and full refunds on cancelled bookings.
- **Auto-Expiry Scheduler:** Automatically marks finished sessions as `COMPLETED` every minute.
- **Admin Console:** Add stations, toggle maintenance status, check-in/complete bookings, and view summary metrics.

## Seeded Demo Accounts
- **Player:** `player@nexusplay.gg` / `player123` (fresh demo starts with `₹5000.00` wallet)
- **Admin:** `admin@nexusplay.gg` / `admin123`

## How to Run

### 1. Backend (Spring Boot + MySQL)
Make sure MySQL 8 is running on `localhost:3306` (default credentials in `backend/src/main/resources/application.yml` are `root` / `root`; override with `DB_USER` and `DB_PASSWORD` environment variables if yours differs).

```powershell
cd backend
$env:DB_PASSWORD="your_mysql_password"
mvn spring-boot:run
```

*(Optional quick fallback without configuring MySQL password: `mvn spring-boot:run "-Dspring-boot.run.profiles=h2,demo"`. The demo profile uses a fresh in-memory database each time. The existing file-backed H2 database remains available with `mvn spring-boot:run "-Dspring-boot.run.profiles=h2"`.)*

### 2. Frontend (React + Vite)
In a second terminal:
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5175`.
"# Nexus-play" 
