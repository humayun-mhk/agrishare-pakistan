# AgriShare AWS architecture

## Intended topology

The deployment is a single-instance semester-project design. Region `ap-southeast-1` (Singapore) is a starting proposal because there is no AWS account/region preference confirmed; deployment region and availability must be checked before creating resources.

```mermaid
flowchart LR
  Browser[Farmer or owner browser] -->|HTTPS and WSS| Nginx[Nginx on EC2]
  Nginx -->|static Vite build| Web[React frontend]
  Nginx -->|REST and WebSocket upgrade| API[FastAPI, one Uvicorn worker]
  API --> DDB[(10 DynamoDB entity tables)]
  API -->|private objects, presigned reads| S3[(Private S3 image bucket)]
  API -->|explicit user endpoint mapping only| SNS[Optional SNS endpoint]
  API --> Journal[Structured service log]
  Journal --> CW[CloudWatch Logs, 14-day retention]
  EC2[Public subnet EC2, encrypted gp3 EBS] --> Nginx
  EC2 -. least-privilege instance role .-> DDB
  EC2 -. least-privilege instance role .-> S3
  EC2 -. least-privilege instance role .-> SNS
```

The CloudFormation template creates a dedicated VPC, one public subnet, internet gateway, one EC2 instance, encrypted EBS, a private versioned S3 bucket, SNS topic, log group, scoped instance role and budget alerts. There is no NAT gateway or load balancer. DynamoDB tables are created separately using the idempotent script.

## Database

Ten DynamoDB entity tables are defined: users, equipment, bookings, reservations, favorites, conversations, messages, payments, reviews and notifications. Each table uses a string `id` partition key, with GSIs defined for owner/farmer history, location/category discovery, equipment/date reservation lookup, conversation participants, messages, payment records, reviews and notifications. Table/index creation is in `backend/scripts/init_dynamodb.py`.

The Boto3 adapter currently uses bounded scans for several search and user-scoped list operations. It is suitable only for the small semester demonstration dataset. Before substantial traffic, change repository operations to query the prepared GSIs, use opaque cursors, and model unique email/payment/review constraints directly in transaction records. Rental-day reservations use conditional inserts with rollback on collision. DynamoDB payment and review/rating writes use transactions. The WebSocket connection registry is process-local and deployment must retain exactly one API worker.

## Data/security boundaries

- Credentials are never held in source or environment variables on the browser. EC2 receives an instance role.
- Refresh credentials are HttpOnly cookies; short-lived JWT access credentials stay in frontend memory.
- The S3 bucket blocks public access and enforces server-side encryption. The API owns uploads, checks image size and file signatures, and returns time-limited S3 image redirects.
- External SNS pushes are off by default. `SNS_USER_ENDPOINTS` must map a user ID to an authorized endpoint ARN; user phone/email details are not accepted as SNS destinations.
- Nginx accepts public web traffic on 80/443 and SSH only from a single `/32` admin address. Backend port 8000 is loopback-only.
- Nginx's safe access log uses `$uri` and omits query strings so WebSocket query tokens are not written into access logs.
- HTTPS requires a real domain and a valid certificate. The deployment block stays in place until those exist.

## Cost and scale constraints

Costs depend on the chosen region, exact account plan/credits, instance runtime, data transfer, request volume, and feature settings. AWS's published T3 table gives a **US East** `t3.micro` Linux rate of `$0.0104/hour` (about `$7.59` for 730 hours), not a Singapore quote. A regional quote must be calculated with the AWS Pricing Calculator before deployment. Public IPv4 is published at `$0.005/hour` (about `$3.65` per 730-hour month) and can be free only when the applicable Free Tier offer covers it. gp3 EBS has region-dependent per-GB-month pricing; AWS's example region at `$0.08/GB-month` makes 12 GiB about `$0.96/month`. These are planning examples, not an account-specific bill.

DynamoDB on-demand requests, S3 storage/requests/transfer, CloudWatch logs, SNS deliveries, snapshots and outbound data can add cost. AWS Free Tier terms and credits depend on account age and plan. Budget alerts notify; they do not cap spending. See current [EC2 T3 pricing](https://aws.amazon.com/ec2/instance-types/t3/), [VPC public IPv4 pricing](https://aws.amazon.com/vpc/pricing/), [EBS pricing](https://aws.amazon.com/ebs/pricing/), [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/), [S3 pricing](https://aws.amazon.com/s3/pricing/) and [Free Tier terms](https://aws.amazon.com/free/terms/).

## Not a verified deployment

No AWS resources were created. The local `aws sts get-caller-identity` check did not produce an authenticated identity, so IAM permissions, account status, credits and expiry cannot be inspected. The proposed region, current account Free Tier/credits, domain and TLS certificate are also unverified. Do not treat this topology as live or as a final regional cost estimate.
