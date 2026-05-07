import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AppModule } from '../app.module';
import { Campaign } from '../auction/entities/campaign.entity';

async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  const repository = app.get<Repository<Campaign>>(getRepositoryToken(Campaign));

  await repository.clear();
  await repository.save([
    repository.create({
      code: 'ACME_HOMEPAGE_TOP',
      advertiser: 'Acme',
      creativeUrl: 'https://cdn.example.com/acme-top-banner.png',
      bidCpm: 2.5,
      budgetLimit: 1000,
      spentBudget: 50,
      active: true,
      supportedFormats: ['banner', 'display'],
      domains: ['news.example.com', 'sports.example.com'],
      pacingWeight: 100,
    }),
    repository.create({
      code: 'FOODAPP_RETARGET',
      advertiser: 'FoodApp',
      creativeUrl: 'https://cdn.example.com/foodapp-300x250.png',
      bidCpm: 3.1,
      budgetLimit: 1500,
      spentBudget: 240,
      active: true,
      supportedFormats: ['banner'],
      domains: ['news.example.com'],
      pacingWeight: 85,
    }),
    repository.create({
      code: 'FINTECH_AWARENESS',
      advertiser: 'FinTech Labs',
      creativeUrl: 'https://cdn.example.com/fintech-awareness.png',
      bidCpm: 1.8,
      budgetLimit: 500,
      spentBudget: 470,
      active: true,
      supportedFormats: ['banner', 'native'],
      domains: ['finance.example.com'],
      pacingWeight: 40,
    }),
  ]);

  await app.close();
}

void seed();
