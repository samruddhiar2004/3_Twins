@description('Azure region (e.g. centralindia)')
param location string = resourceGroup().location

@description('Short unique prefix for resources')
param prefix string = 'agritwin'

@description('PostgreSQL admin login (used when connecting real DB)')
param pgAdminUser string = 'agriadmin'

@secure()
param pgAdminPassword string

// 1. Storage Account (Standard_LRS - pennies/month for raw IoT JSON + Spore Cam snapshots + ONNX models)
resource storage 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name: '${prefix}st${uniqueString(resourceGroup().id)}'
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobSvc 'Microsoft.Storage/storageAccounts/blobServices@2023-01-01' = {
  parent: storage
  name: 'default'
}

resource stateContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-01-01' = {
  parent: blobSvc
  name: 'agritwin-state'
}

resource checkpointContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-01-01' = {
  parent: blobSvc
  name: 'agritwin-checkpoints'
}

// 2. Azure IoT Hub (F1 Free Tier: 8,000 msgs/day, 500 devices - ideal for Azure for Students!)
resource iotHub 'Microsoft.Devices/IotHubs@2023-06-30' = {
  name: '${prefix}-iothub-${uniqueString(resourceGroup().id)}'
  location: location
  sku: {
    name: 'F1'
    capacity: 1
  }
}

// 3. Azure Digital Twins instance (Pay-per-operation; project state summaries only)
resource adt 'Microsoft.DigitalTwins/digitalTwinsInstances@2023-01-31' = {
  name: '${prefix}-adt-${uniqueString(resourceGroup().id)}'
  location: location
}

// 4. Azure Database for PostgreSQL Flexible Server (Burstable B1ms - Student 12-month free eligible)
resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2023-06-01-preview' = {
  name: '${prefix}-pg-${uniqueString(resourceGroup().id)}'
  location: location
  sku: {
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '16'
    administratorLogin: pgAdminUser
    administratorLoginPassword: pgAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
  }
}

// 5. Log Analytics + Container Apps Environment (Consumption plan -> scale to 0 when idle)
resource logs 'Microsoft.OperationalInsights/workspaces@2022-10-01' = {
  name: '${prefix}-logs'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource acaEnv 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${prefix}-aca-env'
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

output storageAccountName string = storage.name
output iotHubName string = iotHub.name
output adtHostName string = adt.properties.hostName
output postgresHost string = postgres.properties.fullyQualifiedDomainName
output acaEnvironmentId string = acaEnv.id
