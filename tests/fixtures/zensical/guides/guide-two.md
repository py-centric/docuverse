---
id: guide-two
title: Guide Two
category: Guide
tags:
  - guide
  - deployment
summary: Deployment guide for Test Zensical Project.
sensitivity: public
---

# Guide Two

Deploy your application with confidence.

## Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
CMD ["node", "index.js"]
```

## Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: test-zensical
spec:
  replicas: 3
  selector:
    matchLabels:
      app: test-zensical
  template:
    metadata:
      labels:
        app: test-zensical
    spec:
      containers:
      - name: app
        image: test-zensical:latest
        ports:
        - containerPort: 3000
```