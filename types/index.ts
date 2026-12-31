import type { Types } from 'mongoose';

export type PersonRole = string;
export type ChallengeType =
  | '250 Box Challenge'
  | '52 Week Challenge'
  | 'Daily Savings Challenge'
  | 'Monthly Savings Challenge'
  | 'Custom Challenge';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
export type TransactionStatus = 'valid' | 'deleted' | 'reversed';
export type ChallengeStatus = 'active' | 'completed' | 'archived';

export interface INotification {
  type: 'milestone' | 'info';
  title: string;
  message: string;
  milestone: number | null;
  read: boolean;
  createdAt: Date;
}

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  profileImage: string;
  role: PersonRole;
  isAdmin?: boolean;
  goalName: string;
  targetAmount: number;
  motivationalMessage: string;
  notifications: INotification[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IChallenge {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  type: ChallengeType;
  targetAmount: number;
  startDate: Date;
  deadline: Date;
  status: ChallengeStatus;
  isActive: boolean;
  boxCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISavingsBox {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  challengeId: Types.ObjectId;
  boxIndex: number;
  label: string;
  amount: number;
  isCompleted: boolean;
  completedAt: Date | null;
  transactionId: Types.ObjectId | null;
  custom: boolean;
}

export interface ITransaction {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  challengeId: Types.ObjectId;
  savingsBoxId: Types.ObjectId | null;
  amount: number;
  date: Date;
  paymentMethod: PaymentMethod;
  note: string;
  status: TransactionStatus;
  type: 'box' | 'custom';
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: PersonRole;
  profileImage: string;
  goalName: string;
  targetAmount: number;
  motivationalMessage: string;
  notifications: INotification[];
}

export interface BoxDTO {
  id: string;
  boxIndex: number;
  label: string;
  amount: number;
  isCompleted: boolean;
  completedAt: string | null;
  transactionId: string | null;
  custom: boolean;
}

export interface ChallengeDTO {
  id: string;
  name: string;
  type: ChallengeType;
  targetAmount: number;
  startDate: string;
  deadline: string;
  status: ChallengeStatus;
  isActive: boolean;
  boxCount: number;
  unit: string;
  plural: string;
  columns: number;
}

export interface ChallengeBundle {
  challenge: ChallengeDTO;
  boxes: BoxDTO[];
  stats: {
    saved: number;
    deposits: number;
    boxTotal: number;
    target: number;
    remaining: number;
    percentage: number;
    completedBoxes: number;
    remainingBoxes: number;
    totalBoxes: number;
    amountsValid: boolean;
  };
}

export interface TransactionDTO {
  id: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  note: string;
  status: TransactionStatus;
  type: 'box' | 'custom';
  savingsBoxId: string | null;
  challengeId: string;
  challengeName: string;
  ownerId?: string;
  ownerName?: string;
  ownerRole?: PersonRole;
}

export interface ProgressDTO {
  saved: number;
  target: number;
  remaining: number;
  percentage: number;
}
