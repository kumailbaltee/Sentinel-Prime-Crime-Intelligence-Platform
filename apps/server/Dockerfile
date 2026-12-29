# Use Node 18
FROM node:18-alpine

WORKDIR /app

# Copy package info and install dependencies
COPY package*.json ./
RUN npm install

# Copy application code
COPY . .

# Expose port 5000
EXPOSE 5000

# Start command
CMD ["npm", "start"]
