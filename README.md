# Platewise: setup and deployment

Try it first: open index.html (keep app.js beside it). It runs in demo mode.

## 1. Database
Create a project at supabase.com. Open SQL Editor, paste schema.sql, run it.

## 2. Keys
Copy the Project URL and the anon/publishable key into the top of app.js.

## 3. Deploy
Drag this folder onto app.netlify.com/drop (or import it from GitHub into Vercel).
In Supabase > Authentication > URL Configuration, set the Site URL and a Redirect URL to your live address.

## 4. Email code
- Authentication > Email Templates: in both "Magic Link" and "Confirm signup", show the code with {{ .Token }}.
- Set up custom SMTP (Resend, Brevo, etc.). Supabase's built-in sender is for testing only.

## 5. Google sign-in
In Google Cloud Console create an OAuth client (Web application). Add the callback URL shown in
Supabase > Authentication > Providers > Google as an authorised redirect URI, then paste the
client ID and secret into Supabase.

## Check before sharing
Sign in with two accounts and confirm neither sees the other's food.
