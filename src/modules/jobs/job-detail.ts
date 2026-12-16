import type {
  Client,
  Job,
  Shop,
  Staff,
} from '../../generated/prisma/client.js';
import {
  bookingStartInMin,
  resolveJobCategory,
  type JobCategory,
} from './job-category.js';

export const MyStatus = {
  Pending: 'pending',
  EnRoute: 'enRoute',
  OnSite: 'onSite',
  Repairing: 'repairing',
  AwaitingSign: 'awaitingSign',
  Completed: 'completed',
} as const;

export type MyStatus = (typeof MyStatus)[keyof typeof MyStatus];

const MY_STATUS_BY_STAFF_JOB_STATUS: Readonly<Record<string, MyStatus>> = {
  PENDING: MyStatus.Pending,
  EN_ROUTE: MyStatus.EnRoute,
  ON_SITE: MyStatus.OnSite,
  REPAIRING: MyStatus.Repairing,
  AWAITING_SIGN: MyStatus.AwaitingSign,
  COMPLETED: MyStatus.Completed,
};

export interface JobDetail {
  jobId: string;
  jobNo: string;
  category: JobCategory;
  shop: {
    shopCode: string;
    clientCode: string;
    name: string;
    address: string | null;
    contact: string | null;
    tel: string | null;
    region: string;
    lat: number | null;
    lng: number | null;
  };
  client: {
    clientCode: string;
    name: string;
  };
  assignee: {
    staffId: string;
    name: string;
    nameEn: string | null;
    position: string | null;
    initials: string | null;
  };
  problem: string;
  priority: string;
  status: string;
  myStatus: MyStatus;
  createdAt: string;
  /** 最后更新时间（历史工单列表按它倒序） */
  updatedAt: string;
  expectedArriveAt: string | null;
  bookingStartInMin: number | null;
  distanceHintM: number | null;
  maintenanceType: string | null;
  maintenanceNote: string | null;
  maintenanceAt: string | null;
  /** 出发/到场留痕（由 /sync/batch 写入） */
  departedAt: string | null;
  arrivedAt: string | null;
  arrivedLat: number | null;
  arrivedLng: number | null;
  offlineReported: boolean;
}

export type JobWithRelations = Job & {
  shop: Shop & { client: Client };
  assignee: Staff;
};

export function toJobDetail(job: JobWithRelations, now: Date): JobDetail {
  return {
    jobId: job.jobId,
    jobNo: job.jobNo,
    category: resolveJobCategory(
      {
        priority: job.priority,
        expectedArriveAt: job.expectedArriveAt,
        shop: job.shop,
      },
      now,
    ),
    shop: {
      shopCode: job.shop.shopCode,
      clientCode: job.shop.clientCode,
      name: job.shop.name,
      address: job.shop.address,
      contact: job.shop.contact,
      tel: job.shop.tel,
      region: job.shop.region,
      lat: job.shop.lat,
      lng: job.shop.lng,
    },
    client: {
      clientCode: job.shop.client.clientCode,
      name: job.shop.client.nameZh,
    },
    assignee: {
      staffId: job.assignee.staffId,
      name: job.assignee.name,
      nameEn: job.assignee.nameEn,
      position: job.assignee.position,
      initials: job.assignee.initials,
    },
    problem: job.problem,
    priority: job.priority,
    status: job.status,
    myStatus:
      MY_STATUS_BY_STAFF_JOB_STATUS[job.staffJobStatus] ?? MyStatus.Pending,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    expectedArriveAt: job.expectedArriveAt?.toISOString() ?? null,
    bookingStartInMin: bookingStartInMin(job.expectedArriveAt, now),
    distanceHintM: null,
    maintenanceType: job.maintenanceType,
    maintenanceNote: job.maintenanceNote,
    maintenanceAt: job.maintenanceAt?.toISOString() ?? null,
    departedAt: job.departedAt?.toISOString() ?? null,
    arrivedAt: job.arrivedAt?.toISOString() ?? null,
    arrivedLat: job.arrivedLat ?? null,
    arrivedLng: job.arrivedLng ?? null,
    offlineReported: job.offlineReported,
  };
}
