# MenuPilot

MenuPilot is a full-stack food and event management platform for planning menus, coordinating kitchens, managing bookings, and organizing suppliers and costs.

The project contains a modern Next.js homepage and an Express.js backend API.

## Live Demo

- Website: https://menu-pilot-frontend.vercel.app

## Features

- Responsive presentation website
- Automatic and manual hero image slider
- Mobile navigation
- Food and event service overview
- Breakfast, lunch, dinner, BBQ, and event sections
- Demo contact form
- Configurable CORS origins
- Backend health-check endpoints
- Express security middleware
- REST-style JSON responses

## Tech Stack

### Frontend

- Next.js 15
- React 19
- TypeScript
- CSS
- Lucide React

### Backend

- Node.js
- Express 5
- JavaScript
- Helmet
- CORS
- MongoDB and Mongoose
- bcrypt.js
- Cookie Parser
- Express Rate Limit
- Node test runner

## Project Structure

```text
MenuPilot/
├── frontend/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── package.json
│   └── tsconfig.json
└── backend/
    ├── src/
    │   ├── index.js
    │   └── server.js
    ├── test/
    │   └── app.test.js
    ├── .env.example
    └── package.json
