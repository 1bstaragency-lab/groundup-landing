# Confirmation email

Subject: **Welcome to GrounduP — a note from Hendrix**

The HTML template is maintained in `confirmation.html`. Apply it to GroundUp's Supabase Authentication → Emails → Confirm sign up template. Keep `{{ .ConfirmationURL }}` intact: Supabase supplies the confirmation link and return destination. Netlify deployments do not apply Supabase email templates.

This is a founder welcome within the existing verification email, not an extra email send. The account still requires confirmation. The public GroundUp PNG logo is used for email-client compatibility; bold Arial/Helvetica provides a reliable minimalist fallback without remote fonts.
