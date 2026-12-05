import mongoose from 'mongoose';
import { IProduct, IProductSpecifications, ProductModel } from '../../models/Product.model';

export interface PublicProductDto {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  currency: 'INR';
  specifications: IProductSpecifications;
}

function toProductDto(doc: Pick<IProduct, '_id' | 'sku' | 'name' | 'brand' | 'category' | 'price' | 'currency' | 'specifications'>): PublicProductDto {
  return {
    id: String(doc._id),
    sku: doc.sku,
    name: doc.name,
    brand: doc.brand,
    category: doc.category,
    price: doc.price,
    currency: doc.currency,
    specifications: doc.specifications,
  };
}

const ALLOWED_SORT_FIELDS: Record<string, Record<string, 1 | -1>> = {
  price_asc: { price: 1, name: 1 },
  price_desc: { price: -1, name: 1 },
  battery_desc: { 'specifications.batteryMah': -1, price: 1 },
  camera_desc: { 'specifications.cameraMp': -1, price: 1 },
};

export interface SearchProductsParams {
  category?: string;
  maxPriceInr?: number;
  minPriceInr?: number;
  brand?: string;
  sortBy?: 'price_asc' | 'price_desc' | 'battery_desc' | 'camera_desc';
  limit?: number;
  page?: number;
}

export async function searchProducts(params: SearchProductsParams): Promise<{
  products: PublicProductDto[];
  total: number;
  page: number;
  limit: number;
}> {
  const filter: Record<string, unknown> = {};
  if (params.category) {
    filter.category = params.category.trim().toLowerCase();
  }
  if (params.brand) {
    filter.brand = new RegExp(`^${params.brand.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  }
  if (params.minPriceInr !== undefined || params.maxPriceInr !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (params.minPriceInr !== undefined) priceFilter.$gte = params.minPriceInr;
    if (params.maxPriceInr !== undefined) priceFilter.$lte = params.maxPriceInr;
    filter.price = priceFilter;
  }

  const limit = Math.min(Math.max(params.limit ?? 10, 1), 50);
  const page = Math.max(params.page ?? 1, 1);
  const skip = (page - 1) * limit;
  const sort = ALLOWED_SORT_FIELDS[params.sortBy ?? 'price_asc'] ?? { price: 1 };

  const [docs, total] = await Promise.all([
    ProductModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    ProductModel.countDocuments(filter),
  ]);

  return {
    products: docs.map(toProductDto),
    total,
    page,
    limit,
  };
}

export async function getProductDetails(productId: string): Promise<PublicProductDto | null> {
  const query = mongoose.isObjectIdOrHexString(productId)
    ? { _id: productId }
    : { sku: productId.trim().toUpperCase() };

  const doc = await ProductModel.findOne(query).lean();
  return doc ? toProductDto(doc) : null;
}

export interface CompareProductsParams {
  category: string;
  maxPriceInr?: number;
  count: number;
  criteria: Array<'price' | 'battery' | 'camera' | 'display' | 'storage'>;
}

export async function compareProducts(params: CompareProductsParams): Promise<{
  category: string;
  maxPriceInr: number | null;
  criteria: string[];
  products: PublicProductDto[];
  highlights: Record<string, string>;
}> {
  const filter: Record<string, unknown> = {
    category: params.category.trim().toLowerCase(),
  };
  if (params.maxPriceInr !== undefined) {
    filter.price = { $lte: params.maxPriceInr };
  }

  const boundedCount = Math.min(Math.max(params.count, 2), 5);
  const docs = await ProductModel.find(filter)
    .sort({ 'specifications.batteryMah': -1, 'specifications.cameraMp': -1, price: 1 })
    .limit(boundedCount)
    .lean();

  const products = docs.map(toProductDto);
  const highlights: Record<string, string> = {};

  if (products.length > 0) {
    const lowestPrice = [...products].sort((a, b) => a.price - b.price)[0];
    const bestBattery = [...products].sort(
      (a, b) => b.specifications.batteryMah - a.specifications.batteryMah,
    )[0];
    const bestCamera = [...products].sort(
      (a, b) => b.specifications.cameraMp - a.specifications.cameraMp,
    )[0];

    if (params.criteria.includes('price')) {
      highlights.bestPrice = `${lowestPrice.name} (₹${lowestPrice.price.toLocaleString('en-IN')})`;
    }
    if (params.criteria.includes('battery')) {
      highlights.bestBattery = `${bestBattery.name} (${bestBattery.specifications.batteryMah} mAh)`;
    }
    if (params.criteria.includes('camera')) {
      highlights.bestCamera = `${bestCamera.name} (${bestCamera.specifications.cameraMp} MP)`;
    }
  }

  return {
    category: params.category,
    maxPriceInr: params.maxPriceInr ?? null,
    criteria: params.criteria,
    products,
    highlights,
  };
}
