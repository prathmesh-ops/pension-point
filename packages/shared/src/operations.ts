import { z } from "zod";

export const EMPLOYEE_SCHEMES = ["OPS", "NPS", "RNPS"] as const;
export type EmployeeScheme = (typeof EMPLOYEE_SCHEMES)[number];

export const EMPLOYEE_STATUSES = ["ACTIVE", "CASE_INITIATED", "RETIRED"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const GRIEVANCE_CATEGORIES = [
  "BANK_CHANGE",
  "NAME_OR_DETAILS",
  "WRONG_AMOUNT",
  "ARREARS",
  "FAMILY_PENSION",
  "PENSION_NOT_CREDITED",
  "LIFE_CERTIFICATE",
] as const;
export type GrievanceCategory = (typeof GRIEVANCE_CATEGORIES)[number];

export const GRIEVANCE_CHANNELS = ["APP", "WHATSAPP", "HELPDESK", "COUNTER"] as const;
export type GrievanceChannel = (typeof GRIEVANCE_CHANNELS)[number];

export const GRIEVANCE_STATUSES = ["NEW", "IN_PROGRESS", "OVERDUE", "RESOLVED"] as const;
export type GrievanceStatus = (typeof GRIEVANCE_STATUSES)[number];

export const NOTIFICATION_CHANNELS = ["WHATSAPP", "SMS", "EMAIL"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_CATEGORIES = [
  "CASE_STAGE",
  "LIFE_CERTIFICATE",
  "GRIEVANCE",
  "BILL_CREDIT",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_STATUSES = ["QUEUED", "SENT", "DELIVERED", "FAILED"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const employeeCreateSchema = z.object({
  employeeCode: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(160),
  designationName: z.string().trim().min(1).max(120),
  departmentId: z.string().uuid(),
  dateOfBirth: isoDate,
  dateOfJoining: isoDate,
  expectedRetirementDate: isoDate,
  payCommission: z.string().trim().min(2).max(16).default("7PC"),
  lastPay: z.number().nonnegative().nullable().optional(),
  scheme: z.enum(EMPLOYEE_SCHEMES).default("OPS"),
});
export type EmployeeCreateInput = z.infer<typeof employeeCreateSchema>;

export interface EmployeeView {
  id: string;
  employeeCode: string;
  name: string;
  designationName: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  dateOfBirth: string;
  dateOfJoining: string;
  expectedRetirementDate: string;
  payCommission: string;
  lastPay: string | null;
  scheme: EmployeeScheme;
  status: EmployeeStatus;
  caseId: string | null;
  source: string;
}

export const grievanceCreateSchema = z.object({
  pensionerNo: z.string().trim().max(40).nullable().optional(),
  pensionerName: z.string().trim().min(2).max(160),
  category: z.enum(GRIEVANCE_CATEGORIES),
  channel: z.enum(GRIEVANCE_CHANNELS).default("COUNTER"),
  targetDate: isoDate,
  notes: z.string().trim().min(3).max(1000),
});
export type GrievanceCreateInput = z.infer<typeof grievanceCreateSchema>;

export const grievanceResolveSchema = z.object({
  resolutionNote: z.string().trim().min(5).max(1000),
});
export type GrievanceResolveInput = z.infer<typeof grievanceResolveSchema>;

export interface GrievanceView {
  id: string;
  requestNo: string;
  pensionerId: string | null;
  pensionerNo: string | null;
  pensionerName: string;
  category: GrievanceCategory;
  channel: GrievanceChannel;
  status: GrievanceStatus;
  targetDate: string;
  receivedAt: string;
  resolvedAt: string | null;
  toneFlag: string | null;
  notes: string;
  resolutionNote: string | null;
  source: string;
}

export interface GrievancesListView {
  items: GrievanceView[];
  counts: {
    open: number;
    overdue: number;
    resolved: number;
    all: number;
    byCategory: Record<GrievanceCategory, number>;
  };
}

export interface NotificationLogView {
  id: string;
  channel: NotificationChannel;
  recipientName: string;
  recipientMasked: string;
  templateKey: string;
  category: NotificationCategory;
  messagePreview: string;
  status: NotificationStatus;
  sentAt: string;
  source: string;
}

export const demoOperationsSeedSchema = z.object({
  version: z.number().int().positive(),
  employees: z.array(
    z.object({
      employeeCode: z.string().trim().min(1),
      name: z.string().trim().min(2),
      designationName: z.string().trim().min(1),
      departmentCode: z.string().trim().min(1),
      dateOfBirth: isoDate,
      dateOfJoining: isoDate,
      expectedRetirementDate: isoDate,
      payCommission: z.string().trim().min(2),
      lastPay: z.number().nonnegative(),
      scheme: z.enum(EMPLOYEE_SCHEMES),
    }),
  ),
  grievances: z.array(
    z.object({
      requestNo: z.string().trim().min(3),
      pensionerNo: z.string().trim().nullable().optional(),
      pensionerName: z.string().trim().min(2),
      category: z.enum(GRIEVANCE_CATEGORIES),
      channel: z.enum(GRIEVANCE_CHANNELS),
      status: z.enum(GRIEVANCE_STATUSES),
      targetDate: isoDate,
      receivedDaysAgo: z.number().int().min(0),
      toneFlag: z.string().trim().nullable().optional(),
      notes: z.string().trim().min(3),
      resolutionNote: z.string().trim().nullable().optional(),
    }),
  ),
  notifications: z.array(
    z.object({
      channel: z.enum(NOTIFICATION_CHANNELS),
      recipientName: z.string().trim().min(2),
      recipientMasked: z.string().trim().min(4),
      templateKey: z.string().trim().min(2),
      category: z.enum(NOTIFICATION_CATEGORIES),
      messagePreview: z.string().trim().min(4),
      status: z.enum(NOTIFICATION_STATUSES),
      hoursAgo: z.number().int().min(0),
    }),
  ),
});
export type DemoOperationsSeed = z.infer<typeof demoOperationsSeedSchema>;
