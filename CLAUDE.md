# MASTER TASK: COMPLETE, POLISH AND DEPLOY KITWRAP

You are now responsible for completing my entire KITWRAP project.

Act as a senior full-stack engineer, DevOps engineer, UI/UX designer, 3D product visualization specialist, and QA engineer.

Your mission is to take the EXISTING project, inspect its current implementation, fix all remaining issues, improve the product, and deploy the finished application publicly.

I do NOT want another prototype, a static mockup, or a list of instructions telling me what to do.

I want you to execute the work directly in my existing project.

## 1. PROJECT CONTEXT

Project name: KITWRAP

GitHub repository:
https://github.com/106724238/KitWrap

Deployment platform: Vercel

Database and authentication: Supabase

Backend: Existing Node.js backend and Vercel API architecture.

Hardware:
- ESP32-C3 Super Mini
- Bluetooth Low Energy (BLE)
- GPS location obtained through the connected phone
- Emergency contact functionality
- Telegram Bot integration

The project is an emergency assistance wearable concept.

The existing project already contains significant implementation work. DO NOT rebuild everything from scratch without first examining the existing code.

Preserve working features and existing architecture wherever possible.

## 2. FIRST: FULL PROJECT AUDIT

Before making changes:

1. Inspect the entire repository.
2. Understand the frontend, backend, database, API routes and firmware.
3. Inspect package.json and dependencies.
4. Inspect the Supabase schema and authentication implementation.
5. Inspect the existing Telegram integration.
6. Inspect the current 3D simulation and CAD-related assets.
7. Identify incomplete features, broken functionality, duplicated files and security issues.

Create a prioritized internal task list and immediately start implementing it.

Do not stop after the audit.

IMPORTANT:
There has previously been an authentication error:

"Cannot read properties of null (reading 'auth')"

Investigate its actual root cause and fix it properly. Do not hide the error with superficial workarounds.

## 3. PROFESSIONAL GITHUB REPOSITORY

Repository:
https://github.com/106724238/KitWrap

Make the repository look like a professional engineering project.

Requirements:

- Clean and organize the folder structure.
- Remove unnecessary files, duplicated code and temporary development artifacts.
- Remove unused dependencies where safe.
- Ensure all required source files are included.
- Add a comprehensive README.md.
- Add a clear project overview.
- Explain the system architecture.
- Document installation and deployment.
- Document environment variables WITHOUT revealing their values.
- Document API endpoints.
- Include screenshots and diagrams where available.
- Add an appropriate .gitignore.
- Include a LICENSE only if an appropriate license is selected.
- Make meaningful Git commits.
- Push all verified changes to the main branch.

NEVER:
- Commit .env files.
- Commit API keys or tokens.
- Commit Supabase service-role credentials.
- Upload node_modules.
- Delete working functionality just to make the repository smaller.

The repository should look like a polished portfolio project that can be inspected by university lecturers, engineers and potential collaborators.

## 4. DEPLOY THE COMPLETE APPLICATION TO VERCEL

Deploy the actual working application to Vercel.

Requirements:

- Configure the correct build settings.
- Configure the correct output directory.
- Configure serverless API routes.
- Configure routing and rewrites if necessary.
- Fix build errors.
- Fix runtime errors.
- Fix API endpoint failures.
- Ensure the production frontend communicates with the production backend.
- Ensure the application does not depend on localhost.
- Ensure refreshing a page does not produce a 404.
- Ensure the application works through HTTPS.

Inspect and configure the required environment variables:

SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
TELEGRAM_BOT_TOKEN

Keep all secrets server-side.

The service-role key and Telegram bot token must NEVER appear in frontend JavaScript, browser responses, GitHub commits or public configuration.

Use Vercel environment variables for production secrets.

If access to my Vercel account or authorization is required, prepare everything possible and request only the specific action that requires my permission.

Do not claim deployment succeeded unless you have verified the production URL.

## 5. TELEGRAM INTEGRATION – MUST WORK

This is one of the most important features.

I want messages submitted through the KITWRAP website to actually arrive in my Telegram.

Implement and verify the complete flow:

Website form
→ Backend API
→ Server-side validation
→ Telegram Bot API
→ My Telegram account/group

Requirements:

- Connect the existing Telegram bot.
- Reuse the existing working implementation where appropriate.
- Keep the bot token private.
- Validate incoming messages.
- Validate required fields.
- Handle Telegram API failures.
- Return meaningful success and error responses.
- Prevent duplicate submissions where appropriate.
- Add basic rate limiting and input sanitization.
- Provide clear feedback on the website after submission.

The Telegram message should be professionally formatted and contain relevant information such as:

- Sender name
- Message
- Contact information, if provided
- Submission timestamp
- Relevant KITWRAP event information

IMPORTANT:

Test the actual Telegram delivery, not just the frontend form.

If the bot token or chat ID is missing, tell me exactly which value or permission is required. Do not invent credentials.

## 6. RESPONSIVE DESIGN – ALL DEVICES

The website must look professional and function correctly on:

- Windows desktop
- macOS
- Laptop screens
- iPad
- Android phones
- iPhones

Requirements:

- Fully responsive layouts.
- No horizontal overflow.
- No broken navigation.
- No overlapping text.
- No inaccessible buttons.
- Proper mobile typography.
- Correct image scaling.
- Responsive forms and dashboards.
- Touch-friendly interactions.
- Consistent spacing and visual hierarchy.

Test common viewport sizes:

- 1920 × 1080
- 1440 × 900
- 1024 × 768
- 768 × 1024
- 390 × 844
- 360 × 800

IMPORTANT BLUETOOTH REQUIREMENT:

Web Bluetooth is not supported by Safari on iPhone.

Do not falsely claim that direct BLE connectivity works on every browser.

Make the website fully responsive across devices and implement graceful handling for unsupported Bluetooth environments.

Preserve Android BLE functionality where supported.

For iPhone, provide a clear compatibility message and an appropriate architecture path for a future native iOS companion application if direct BLE access is required.

The rest of the website must remain fully functional.

## 7. 3D SIMULATION – PREMIUM PRODUCT QUALITY

This section is extremely important.

I want the KITWRAP simulation to look like a real, professionally designed technology product.

Use the reference image I provide as the visual target.

Do not simply create a primitive box with a few components attached.

Improve the existing simulation rather than replacing it with an unrelated design.

Product specifications:

- ESP32-C3 Super Mini
- Compact wearable electronics
- Realistic internal component arrangement
- Clean enclosure geometry
- Professional industrial design
- Realistic material properties
- Accurate proportions
- High-quality lighting and shadows
- Smooth edges and rounded corners
- Proper component placement
- Realistic PCB appearance
- Detailed internal electronics

Visual requirements:

- Premium industrial design.
- Realistic materials.
- Professional product-rendering quality.
- Clean presentation.
- Dark or neutral studio environment.
- Accurate proportions.
- High-quality shadows and reflections.
- No distorted or floating components.
- No visually unfinished geometry.

If the existing project supports interactive 3D:

- Allow users to rotate the model.
- Allow zooming.
- Allow inspection of internal components.
- Provide useful model-viewing controls.
- Keep performance optimized.

If there are multiple product configurations, preserve them and make their differences clear.

The simulation should be visually impressive enough for a university presentation and engineering portfolio.

Do not fabricate hardware specifications or claim that simulated components have been physically tested.

## 8. DATABASE AND AUTHENTICATION

Review the existing Supabase implementation.

The existing database includes:

- profiles
- emergency_contacts
- alerts

Requirements:

- Verify database queries.
- Fix authentication errors.
- Verify user registration and login.
- Verify session persistence.
- Verify authorization.
- Ensure users can only access their own private information.
- Verify emergency contact management.
- Verify alert storage.
- Handle expired sessions gracefully.

Review Row Level Security policies.

Never expose privileged database credentials to the browser.

Do not destroy existing data or recreate the database unnecessarily.

## 9. TESTING AND QUALITY ASSURANCE

Before declaring completion, test the application.

At minimum:

- Production build succeeds.
- Frontend loads correctly.
- API routes respond correctly.
- Supabase connection works.
- Authentication works.
- Telegram message delivery works.
- Forms validate correctly.
- Mobile layouts work.
- Navigation works.
- No critical console errors.
- No broken production routes.
- No leaked credentials.
- Existing functionality remains intact.

Fix errors instead of merely documenting them.

## 10. EXECUTION RULES

Follow these rules throughout the task:

1. Work directly in the existing repository.
2. Do not ask me to manually rewrite code.
3. Do not give me generic tutorials.
4. Do not stop after generating a plan.
5. Make actual code changes.
6. Preserve existing working features.
7. Use free solutions wherever reasonably possible.
8. Do not introduce paid dependencies or services without asking.
9. Do not fabricate successful tests.
10. Never expose secrets.
11. Do not delete important project files without checking their purpose.
12. Commit and push verified changes.
13. Deploy to Vercel and verify the live application.

If a task requires my account authorization, request only that specific authorization and continue with everything else.

If a task is blocked, complete all independent tasks first.

## 11. FINAL DELIVERABLES

When finished, provide a clear completion report containing:

1. GitHub repository URL.
2. Vercel production URL.
3. Summary of frontend improvements.
4. Summary of backend improvements.
5. Telegram integration test results.
6. Supabase authentication and database test results.
7. Responsive testing results.
8. 3D simulation improvements.
9. List of remaining limitations, if any.
10. Exact actions I still need to perform, if any.

Clearly distinguish:

- Completed and verified.
- Implemented but not yet verified.
- Blocked by missing authorization or credentials.

Do not report a feature as complete just because its code exists.

# FINAL OBJECTIVE

Turn KITWRAP into a polished, functional, publicly accessible and professionally presented engineering project.

I want the final result to be something I can confidently demonstrate to my lecturers and include in my engineering portfolio.

Start by inspecting the repository, then execute the entire task from beginning to end.

DO NOT STOP AT THE PLANNING STAGE.
