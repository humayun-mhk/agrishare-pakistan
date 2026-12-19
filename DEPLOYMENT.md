# Deployment guide

## Current deployment status

The application is **not deployed**. The requested read-only AWS identity check returned no authenticated identity. That blocks account permission checks, Free Tier/credit/expiry verification and region-specific pricing confirmation. No AWS resources were provisioned or modified. A real DNS name and TLS certificate are also not configured, so the public HTTPS URL cannot be completed.

The deployment assets are ready for review:

- `backend/infrastructure/template.yaml`: dedicated minimal VPC and single EC2 stack with budget notifications.
- `backend/scripts/init_dynamodb.py`: create missing application tables and GSIs without deleting tables.
- `backend/deploy/iam-policy.json`: parameterized least-privilege policy reference.
- `backend/deploy/nginx-agrishare.conf`: React history fallback, REST proxy, WebSocket upgrade, upload cap and HTTPS redirect.
- `backend/deploy/agrishare-api.service`: one-worker systemd process.
- `backend/deploy/cloudwatch-agent.json`: 14-day app log retention configuration.
- `backend/scripts/deploy_ec2.sh`: deploy code to a separately prepared EC2 host; it does not create AWS resources.

## Before any provisioning

1. Authenticate the AWS CLI to the intended account using the account owner's chosen method. Do not paste access keys into chat or the repository.
2. Confirm account owner authorization, account permissions, plan, credit balance and expiry in Billing. Confirm the account can create the required VPC, EC2, DynamoDB, S3, IAM, SNS, CloudWatch and Budgets resources.
3. Select a region and a real domain. Verify EC2 instance availability and exact region pricing in the AWS Pricing Calculator; estimate EC2 hours, public IPv4, EBS, DynamoDB requests/storage/indexes, S3 requests/storage/transfer, CloudWatch logs, SNS and data transfer.
4. Review the CloudFormation changeset, budget email, SSH `/32`, S3 bucket name, AMI ID, instance family and budget amount. Budget alerts do not impose a hard spending limit.
5. Obtain explicit authorization for the resulting resources and potential charges before deploying.

The public AWS Free Tier pages describe offers for new customers, but this workspace cannot determine whether the target account qualifies, which account plan it uses, or when credits expire. AWS says new customer credits and Free Plan eligibility depend on signup status and the chosen plan; verify these in the account Billing console.

## Deployment sequence after verification

1. Create an HTTPS DNS record and choose an available Linux AMI in the verified region.
2. Create a private key pair and restrict inbound SSH to the administrator's `/32`.
3. Review and deploy the CloudFormation template under a new AgriShare-specific stack name. Do not use a university lab stack or adopt unrelated resources.
4. SSH to the new host, install Python 3.12, Node is only required for local frontend builds, Nginx, Certbot and the CloudWatch Agent. Create the `agrishare` service user and `/opt/agrishare/venv`.
5. Configure an encrypted, root-owned `/etc/agrishare/agrishare.env` with a random 32+ character JWT secret, exact HTTPS origin, AWS region, bucket, table backend, and no long-lived AWS keys. Provision the table GSIs and verify S3 role access.
6. Set up the certificate and replace the example host in the Nginx config. Configure CloudWatch Agent using the supplied file and verify log retention.
7. Install the systemd unit and Nginx server block, then use `backend/scripts/deploy_ec2.sh` for code deployment.
8. Run health checks and manually verify registration, role checks, equipment uploads/search, reservation conflicts, WebSocket reconnection, each simulated payment method, reviews and notifications from desktop and mobile browsers.

## Cost notes

An illustrative US East `t3.micro` Linux compute figure is `$0.0104/hour`; 730 hours is about `$7.59`, before other charges. A public IPv4 address is currently listed at `$0.005/hour` (about `$3.65`/730 hours), and may or may not be covered by applicable Free Tier usage. EBS gp3 pricing is regional; at AWS's example `$0.08/GiB-month`, 12 GiB is `$0.96` per month. These are not regional/account quotes. DynamoDB, S3, log retention, SNS, snapshots and outbound transfer may add costs. Verify live regional prices before stack creation using [AWS pricing](https://aws.amazon.com/pricing/).

## Cleanup

The CloudFormation stack is designed to own its application resources. Before deleting anything, confirm the exact stack name and review a CloudFormation change set for deletion. Export any data you need first. S3 has versioning enabled, so object versions must be explicitly reviewed and removed before the bucket can be deleted. Do not remove VPCs, buckets, tables, keys, or instances not owned by the AgriShare stack. This project does not automatically clean up AWS resources.
