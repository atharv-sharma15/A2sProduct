# Learn Kubernetes with the CreatorAI backend

Everything here runs **only on your Mac**. It does not touch Render, Vercel or the real Neon database.

## What each file does

| File | Kubernetes object | Does the job of... |
|---|---|---|
| `../backend/Dockerfile` | (image recipe) | Render's "build" step |
| `00-namespace.yaml` | Namespace | A folder for all our objects |
| `01-config.yaml` | ConfigMap | Render's non-secret env vars |
| *(step 4 command)* | Secret | Render's secret env vars |
| `02-postgres.yaml` | PVC + Deployment + Service | Neon (a local practice database) |
| `03-api.yaml` | Deployment + Service | Render's web service: run, restart, health-check, load-balance |
| `04-autoscale.yaml` | HorizontalPodAutoscaler | Auto-scaling (Render charges for this) |
| `05-cronjob.yaml` | CronJob | cron-job.org |

## Step 1: Start Docker and turn on Kubernetes

1. Open **Docker Desktop** and wait until it says *Engine running*.
2. Settings (gear icon) → **Kubernetes** → tick **Enable Kubernetes** → pick **kubeadm** if asked → **Apply & restart**. Wait for the green "Kubernetes running".
3. Check in a terminal:
   ```bash
   kubectl config use-context docker-desktop
   kubectl get nodes          # should show 1 node, STATUS Ready
   ```

## Step 2: Docker on its own first

```bash
cd ~/A2sProduct
docker build -t creatorai-api:1.0 ./backend
docker run --rm -p 8000:8000 -e AUTH_DEV_MODE=true creatorai-api:1.0
```
Open http://localhost:8000/docs. It works, using SQLite inside the container. Press `Ctrl+C` to stop.

**Learn:** image versus container, layers and caching (change one line of code and rebuild: it's fast because `pip install` is cached), and why `.dockerignore` keeps `.env` out of the image.

## Step 3: Make sure the cluster can see the image

Docker Desktop's Kubernetes (kubeadm) uses the same images as Docker, so step 2's build is enough.
(Using kind instead? Run `kind load docker-image creatorai-api:1.0`. Using minikube? Run `minikube image load creatorai-api:1.0`.)

## Step 4: Create the namespace, settings and secrets

```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-config.yaml

# Secrets are created by command, never written into git. These are random, local-only values.
PGPASS=$(openssl rand -hex 16)
kubectl -n creatorai create secret generic creatorai-secrets \
  --from-literal=POSTGRES_PASSWORD="$PGPASS" \
  --from-literal=DATABASE_URL="postgresql://creatorai:$PGPASS@postgres:5432/creatorai" \
  --from-literal=CRON_SECRET="$(openssl rand -hex 16)"

kubectl -n creatorai get configmap,secret
```
**Learn:** ConfigMap versus Secret. Try `kubectl -n creatorai get secret creatorai-secrets -o yaml`: the values are only **base64**, not encrypted. That's why real clusters restrict who can read Secrets.

## Step 5: Start the database, then the API

```bash
kubectl apply -f k8s/02-postgres.yaml
kubectl -n creatorai get pods -w        # wait for postgres 1/1 Running, then Ctrl+C

kubectl apply -f k8s/03-api.yaml
kubectl -n creatorai get pods -w        # two creatorai-api pods: Init:0/1 → Running 1/1
```
**Learn:** Deployment → ReplicaSet → Pods; init containers; readiness versus liveness probes.
Useful commands:
```bash
kubectl -n creatorai describe pod <pod-name>   # events: why something is failing
kubectl -n creatorai logs <pod-name>           # the app's output
kubectl -n creatorai logs -l app=creatorai-api --prefix   # logs from both API pods
```

## Step 6: Call your API

```bash
kubectl -n creatorai port-forward svc/creatorai-api 8000:80
```
Leave that running and open a second terminal:
```bash
curl localhost:8000/api/health
curl -X POST localhost:8000/api/collabs -H "Authorization: Bearer dev:alice" \
  -H "Content-Type: application/json" -d '{"brandName":"Myntra","amount":20000,"dueDate":"2026-12-25"}'
curl localhost:8000/api/collabs -H "Authorization: Bearer dev:alice"
curl localhost:8000/api/collabs -H "Authorization: Bearer dev:bob"     # [] : user isolation works
```
**Learn:** Service (stable name plus load balancing) and port-forward. Both API pods share **one** Postgres, which is why the API must be *stateless*. With SQLite, each pod would have its own file and different data!

## Step 7: See Kubernetes' superpowers

**Self-healing:** kill a pod and watch it come back.
```bash
kubectl -n creatorai delete pod -l app=creatorai-api --wait=false
kubectl -n creatorai get pods -w
```
**Scaling:**
```bash
kubectl -n creatorai scale deployment creatorai-api --replicas=4
kubectl -n creatorai get pods
```
**Data survives restarts (PVC):** delete the Postgres pod, wait for the new one, then list the collabs again. Myntra is still there.
```bash
kubectl -n creatorai delete pod -l app=postgres
```
**Zero-downtime update:** change something small (for example the `title=` in `backend/app/main.py`), then:
```bash
docker build -t creatorai-api:1.1 ./backend
kubectl -n creatorai set image deployment/creatorai-api api=creatorai-api:1.1
kubectl -n creatorai rollout status deployment/creatorai-api
kubectl -n creatorai rollout undo deployment/creatorai-api     # instant rollback to 1.0
```
**A broken release:** set the image to a tag that doesn't exist (`creatorai-api:9.9`). The new pod shows `ErrImagePull`, but the old pods **keep serving**, thanks to `maxUnavailable: 0`. Fix it with `rollout undo`.

## Step 8: The reminders CronJob

```bash
kubectl apply -f k8s/05-cronjob.yaml
kubectl -n creatorai create job --from=cronjob/reminders reminders-now   # run it now, don't wait 10 min
kubectl -n creatorai logs job/reminders-now      # {"ok":true,"sent":0}
```

## Step 9 (optional): Autoscaling

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
kubectl apply -f k8s/04-autoscale.yaml
kubectl -n creatorai get hpa -w       # TARGETS shows CPU %; send lots of requests and watch REPLICAS grow
kubectl top pods -n creatorai
```

## Clean up

```bash
kubectl delete namespace creatorai     # removes everything above, including the practice database
```
To free memory, also untick *Enable Kubernetes* in Docker Desktop when you're done.

## Common errors

| You see | Meaning | Fix |
|---|---|---|
| `ErrImagePull` / `ImagePullBackOff` | The cluster can't find the image | Step 3; check the tag matches |
| `CrashLoopBackOff` | The app starts and crashes | `kubectl logs <pod> --previous` |
| `CreateContainerConfigError` | A missing Secret or ConfigMap key | Step 4 |
| `Pending` | Not enough CPU/memory, or the PVC isn't bound | `kubectl describe pod <pod>` |
| Pod `0/1 Running` | The readiness probe is failing | `kubectl describe pod`, then check `/api/health` |

## How it maps to an interview answer

"Today the backend runs on Render, a managed platform. To learn Kubernetes I containerised it with Docker and deployed it on a local cluster:
- a Deployment with 2 replicas, readiness and liveness probes, and resource limits;
- a Service for load balancing;
- a ConfigMap and a Secret for settings;
- a CronJob replacing cron-job.org;
- an HPA for autoscaling.
I tested self-healing, rolling updates and rollbacks. For production I'd use a managed cluster like GKE or EKS, keep Neon as a managed database instead of running Postgres in the cluster, add an Ingress with HTTPS, and push images to a registry from CI."
