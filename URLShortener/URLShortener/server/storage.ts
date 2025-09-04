import { type User, type InsertUser, type Url, type InsertUrl, type Click, type InsertClick } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // URL methods
  getUrl(id: string): Promise<Url | undefined>;
  getUrlByShortCode(shortCode: string): Promise<Url | undefined>;
  createUrl(url: InsertUrl): Promise<Url>;
  updateUrl(id: string, updates: Partial<Url>): Promise<Url | undefined>;
  deleteUrl(id: string): Promise<boolean>;
  getAllUrls(): Promise<Url[]>;
  isShortCodeAvailable(shortCode: string): Promise<boolean>;
  
  // Click methods
  createClick(click: InsertClick): Promise<Click>;
  getClicksByUrlId(urlId: string): Promise<Click[]>;
  getClicksInTimeRange(urlId: string, startTime: Date, endTime: Date): Promise<Click[]>;
  getAllClicks(): Promise<Click[]>;
  getClicksGroupedByHour(urlId?: string): Promise<{ hour: number; clicks: number }[]>;
  getClicksGroupedByCountry(): Promise<{ country: string; clicks: number }[]>;
  getClicksGroupedByDevice(): Promise<{ device: string; clicks: number }[]>;
  getClicksGroupedByBrowser(): Promise<{ browser: string; clicks: number }[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private urls: Map<string, Url>;
  private clicks: Map<string, Click>;
  private shortCodeMap: Map<string, string>; // shortCode -> urlId

  constructor() {
    this.users = new Map();
    this.urls = new Map();
    this.clicks = new Map();
    this.shortCodeMap = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getUrl(id: string): Promise<Url | undefined> {
    return this.urls.get(id);
  }

  async getUrlByShortCode(shortCode: string): Promise<Url | undefined> {
    const urlId = this.shortCodeMap.get(shortCode);
    if (!urlId) return undefined;
    return this.urls.get(urlId);
  }

  async createUrl(insertUrl: InsertUrl): Promise<Url> {
    const id = randomUUID();
    const shortCode = insertUrl.customCode || this.generateShortCode();
    
    const url: Url = {
      ...insertUrl,
      id,
      shortCode,
      clicks: 0,
      isActive: true,
      createdAt: new Date(),
    };
    
    this.urls.set(id, url);
    this.shortCodeMap.set(shortCode, id);
    return url;
  }

  async updateUrl(id: string, updates: Partial<Url>): Promise<Url | undefined> {
    const url = this.urls.get(id);
    if (!url) return undefined;
    
    const updatedUrl = { ...url, ...updates };
    this.urls.set(id, updatedUrl);
    return updatedUrl;
  }

  async deleteUrl(id: string): Promise<boolean> {
    const url = this.urls.get(id);
    if (!url) return false;
    
    this.shortCodeMap.delete(url.shortCode);
    this.urls.delete(id);
    return true;
  }

  async getAllUrls(): Promise<Url[]> {
    return Array.from(this.urls.values()).sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async isShortCodeAvailable(shortCode: string): Promise<boolean> {
    return !this.shortCodeMap.has(shortCode);
  }

  async createClick(insertClick: InsertClick): Promise<Click> {
    const id = randomUUID();
    const click: Click = {
      ...insertClick,
      id,
      timestamp: new Date(),
    };
    
    this.clicks.set(id, click);
    
    // Update URL click count
    const url = this.urls.get(insertClick.urlId);
    if (url) {
      await this.updateUrl(insertClick.urlId, { clicks: url.clicks + 1 });
    }
    
    return click;
  }

  async getClicksByUrlId(urlId: string): Promise<Click[]> {
    return Array.from(this.clicks.values()).filter(click => click.urlId === urlId);
  }

  async getClicksInTimeRange(urlId: string, startTime: Date, endTime: Date): Promise<Click[]> {
    return Array.from(this.clicks.values()).filter(click => 
      click.urlId === urlId && 
      click.timestamp >= startTime && 
      click.timestamp <= endTime
    );
  }

  async getAllClicks(): Promise<Click[]> {
    return Array.from(this.clicks.values());
  }

  async getClicksGroupedByHour(urlId?: string): Promise<{ hour: number; clicks: number }[]> {
    const relevantClicks = urlId 
      ? Array.from(this.clicks.values()).filter(click => click.urlId === urlId)
      : Array.from(this.clicks.values());
    
    const hourCounts = new Map<number, number>();
    
    relevantClicks.forEach(click => {
      const hour = click.timestamp.getHours();
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    });
    
    return Array.from(hourCounts.entries()).map(([hour, clicks]) => ({ hour, clicks }));
  }

  async getClicksGroupedByCountry(): Promise<{ country: string; clicks: number }[]> {
    const countryCounts = new Map<string, number>();
    
    Array.from(this.clicks.values()).forEach(click => {
      const country = click.country || 'Unknown';
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
    });
    
    return Array.from(countryCounts.entries())
      .map(([country, clicks]) => ({ country, clicks }))
      .sort((a, b) => b.clicks - a.clicks);
  }

  async getClicksGroupedByDevice(): Promise<{ device: string; clicks: number }[]> {
    const deviceCounts = new Map<string, number>();
    
    Array.from(this.clicks.values()).forEach(click => {
      const device = click.device || 'Unknown';
      deviceCounts.set(device, (deviceCounts.get(device) || 0) + 1);
    });
    
    return Array.from(deviceCounts.entries())
      .map(([device, clicks]) => ({ device, clicks }))
      .sort((a, b) => b.clicks - a.clicks);
  }

  async getClicksGroupedByBrowser(): Promise<{ browser: string; clicks: number }[]> {
    const browserCounts = new Map<string, number>();
    
    Array.from(this.clicks.values()).forEach(click => {
      const browser = click.browser || 'Unknown';
      browserCounts.set(browser, (browserCounts.get(browser) || 0) + 1);
    });
    
    return Array.from(browserCounts.entries())
      .map(([browser, clicks]) => ({ browser, clicks }))
      .sort((a, b) => b.clicks - a.clicks);
  }

  private generateShortCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    // Ensure uniqueness
    if (this.shortCodeMap.has(result)) {
      return this.generateShortCode();
    }
    
    return result;
  }
}

export const storage = new MemStorage();
