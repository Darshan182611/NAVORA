import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IProductSpecifications {
  batteryMah: number;
  cameraMp: number;
  display: string;
  storageGb: number;
  ramGb: number;
  processor: string;
}

export interface IProduct extends Document {
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  currency: 'INR';
  specifications: IProductSpecifications;
  createdAt: Date;
  updatedAt: Date;
}

const specificationsSchema = new Schema<IProductSpecifications>(
  {
    batteryMah: { type: Number, required: true, min: 1000 },
    cameraMp: { type: Number, required: true, min: 1 },
    display: { type: String, required: true, trim: true },
    storageGb: { type: Number, required: true, min: 16 },
    ramGb: { type: Number, required: true, min: 2 },
    processor: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const productSchema = new Schema<IProduct>(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    category: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 50,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      enum: ['INR'],
      required: true,
      default: 'INR',
    },
    specifications: {
      type: specificationsSchema,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

productSchema.index({ category: 1, price: 1 });

export const ProductModel: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>('Product', productSchema);
