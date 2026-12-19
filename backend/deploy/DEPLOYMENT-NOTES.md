# Deployment assets

The Nginx server block requires a real DNS name and a valid TLS certificate. Replace `agrishare.example.pk`, provision a certificate (for example with Certbot after DNS points to the instance), and test with `nginx -t` before enabling the site. It intentionally redirects normal HTTP traffic to HTTPS.

Use the supplied systemd service with one Uvicorn worker. The in-memory WebSocket fan-out is single-process; multiple workers would split connections and stop messages from reaching other workers. DynamoDB and S3 use the EC2 instance role, never static AWS keys. Put secrets in `/etc/agrishare/agrishare.env`, owned by root with mode `0600`.

Set the backend environment values from `.env.example`, including a generated 32+ character JWT secret, exact HTTPS origin, table names, and S3 bucket. SNS delivery is off unless an administrator maps a user ID to an explicitly authorized SNS platform endpoint in `SNS_USER_ENDPOINTS` (JSON object). Do not place phone numbers or email addresses in this setting, and do not enable SMS subscriptions for the demo. CloudWatch log storage and SNS deliveries can incur charges.
