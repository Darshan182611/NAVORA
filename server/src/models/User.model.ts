import mongoose, { Document, Model, Schema } from 'mongoose';

export type UserRole = 'VIEWER' | 'SUPPORT' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['VIEWER', 'SUPPORT', 'ADMIN'],
      required: true,
      default: 'VIEWER',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'DISABLED'],
      required: true,
      default: 'ACTIVE',
    },
  },
  {
    timestamps: true,
  },
);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', userSchema);
