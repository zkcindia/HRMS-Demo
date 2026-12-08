export type GoalQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Annual';

export type GoalStatus =
  | 'Draft'
  | 'Assigned'
  | 'In Progress'
  | 'At Risk'
  | 'Completed'
  | 'Not Achieved'
  | 'Cancelled';

export type GoalPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface EmployeeGoal {
  id: string;
  employeeId: string;
  employeeName: string;
  cycleId: string;
  quarter?: GoalQuarter;
  objective: string;
  keyResult: string;
  description?: string;
  department: string;
  designation: string;
  branchId?: string;
  branchName?: string;
  managerId?: string;
  managerName?: string;
  weight: number; // e.g. 40 (must total 100% per employee/quarter)
  target: number; // numeric target, e.g. 100
  currentValue: number; // current progress value
  unit: string; // '%', 'audits', 'tests', 'days', '₹'
  achievementPercentage: number; // auto: (currentValue / target) * 100
  priority: GoalPriority;
  startDate?: string;
  dueDate: string;
  status: GoalStatus;
  managerComments?: string;
  employeeComments?: string;
  updatedAt: string;
  metricType?: 'percentage' | 'numeric' | 'currency' | 'boolean';
  startValue?: number;
  alignment?: string;
}

export interface KPITemplateItem {
  id?: string;
  name?: string;
  kpiName?: string;
  code?: string;
  department?: string;
  designation?: string;
  category?:
    | 'Technical Performance'
    | 'Safety Compliance'
    | 'Project Delivery'
    | 'Quality & Documentation'
    | 'Leadership & Collaboration'
    | 'Statutory Punctuality'
    | string;
  description: string;
  measurementMethod?: string;
  measurementUnit?: string;
  target?: number;
  targetScale?: string;
  unit?: string;
  weight?: number;
  defaultWeight?: number;
  frequency?: 'Monthly' | 'Quarterly' | 'Annual';
  active?: boolean;
}

export interface KPITemplate {
  id: string;
  title: string;
  department: string;
  designation: string;
  description: string;
  items: KPITemplateItem[];
  totalWeight?: number;
  active?: boolean;
  isActive?: boolean;
}

export type ReviewWorkflowStatus =
  | 'Not Started'
  | 'Employee Update'
  | 'Manager Review'
  | 'Employee Acknowledgement'
  | 'Employee Disagreement Raised'
  | 'HR Review'
  | 'Completed';

export interface EmployeeQuarterlyReview {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  department: string;
  designation: string;
  branchId?: string;
  branchName?: string;
  reportingManager?: string;
  managerName?: string;
  cycleId: string;
  quarter: string;
  status: ReviewWorkflowStatus;
  
  // Scores
  okrScore?: number;
  kpiScore?: number;
  selfRating?: number;
  selfAssessmentComments?: string;
  managerRating: number; // 1.0 to 5.0
  managerRatingBand?: string;
  ratingLabel?: string;
  weightedFinalScore?: number;

  // Manager Assessment
  strengths: string;
  areasOfImprovement: string;
  keyAchievements: string;
  developmentNeeds: string;
  recommendedTraining?: string;
  promotionRecommendation:
    | 'No Change'
    | 'Promotion'
    | 'Role Change'
    | 'Additional Responsibility'
    | 'Training Required'
    | 'Performance Improvement Plan'
    | 'Ready Now'
    | 'Ready in 6-12 Months'
    | 'Well Placed'
    | 'Needs Development'
    | string;
  meritRecommendationPercent?: number;
  managerComments: string;
  managerSubmittedAt?: string;
  managerSubmittedBy?: string;

  // Employee Acknowledgement
  employeeComments?: string;
  employeeAcknowledgedAt?: string;
  employeeDisagreement?: boolean;
  employeeDisagreed?: boolean;
  disagreementNotes?: string;

  // HR Review
  hrComments?: string;
  hrReviewedAt?: string;
  hrReviewedBy?: string;
}

export type AppraisalStatus =
  | 'Draft'
  | 'Manager Review'
  | 'Employee Acknowledgement'
  | 'HR Review'
  | 'Calibration'
  | 'Final Approval'
  | 'Completed';

export interface EmployeeAnnualAppraisal {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  department: string;
  designation: string;
  branchId?: string;
  branchName?: string;
  reportingManager?: string;
  cycleId: string;
  status: AppraisalStatus;

  // Quarterly Components
  q1Score?: number;
  q2Score?: number;
  q3Score?: number;
  q4Score?: number;

  // Weighted Component Breakdown
  okrWeightedScore?: number; // 40%
  kpiWeightedScore?: number; // 30%
  managerRatingWeighted?: number; // 20%
  feedback360Score: number; // 10%

  finalCompositeScore: number; // e.g. 4.67
  compositeScore: number; // synonym for finalCompositeScore
  finalRatingLabel?: string;
  ratingBand: string; // synonym for finalRatingLabel

  okrScore: number;
  kpiScore: number;
  managerScore: number;
  appraisalSummary?: string;

  // Recommendations
  promotionRecommended?: boolean;
  promotionRecommendation?: string;
  proposedDesignation?: string;
  meritRecommended?: boolean;
  meritIncreasePercentage?: number;
  meritIncrementPercent?: number;
  meritIncreaseAmount?: number;

  managerComments?: string;
  hrComments?: string;
  calibrationNotes?: string;
  completedAt?: string;
  financialYear?: string;
  reviewerName?: string;
  goalsSummary?: string;
  strengths?: string;
  areasOfImprovement?: string;
  effectiveDate?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export type FeedbackRelationship =
  | 'Self'
  | 'Manager'
  | 'Peer'
  | 'Direct Report'
  | 'Project Lead'
  | 'HR';

export interface Feedback360Question {
  id: string;
  category: string;
  question: string;
  maxScore: number; // usually 5
}

export interface Feedback360Request {
  id: string;
  employeeId: string;
  employeeName: string;
  cycleId: string;
  reviewerId: string;
  reviewerName: string;
  relationship: FeedbackRelationship;
  weight?: number; // % contribution to 360 overall
  status: 'Pending' | 'Submitted';
  isAnonymous: boolean;
  dueDate?: string;
  ratings?: any;
  overallRating?: number;
  strengths?: string;
  areasToDevelop?: string;
  submittedAt?: string;
}

export type PIPStatus =
  | 'Draft'
  | 'Active'
  | 'Under Review'
  | 'Successfully Completed'
  | 'Extended'
  | 'Unsuccessful'
  | 'Separation Initiated'
  | 'Closed';

export interface PerformancePIP {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  department: string;
  designation: string;
  branchId?: string;
  branchName?: string;
  reason: string;
  performanceGaps: string;
  expectedImprovement?: string;
  actionPlan: string;
  supportTraining?: string;
  supportProvided?: string;
  successCriteria?: string;
  startDate: string;
  endDate: string;
  checkInDates?: string[];
  checkInFrequency?: 'Weekly' | 'Bi-Weekly' | 'Monthly' | string;
  milestones?: {
    id: string;
    date: string;
    targetDescription: string;
    status: 'Pending' | 'Completed' | string;
  }[];
  managerId?: string;
  managerName: string;
  hrOwnerId?: string;
  hrOwnerName?: string;
  hrCoordinator?: string;
  status: PIPStatus;
  finalReviewNotes?: string;
  closedAt?: string;
}

export type PromotionStatus =
  | 'Recommended'
  | 'Department Approval'
  | 'HR Approval'
  | 'Management Approval'
  | 'Approved'
  | 'Effective'
  | 'Rejected';

export interface PromotionApprovalTier {
  tier: number;
  tierName?: string;
  role?: string;
  approverName: string;
  approverRole?: string;
  decision: 'pending' | 'approved' | 'rejected';
  date?: string;
  comments?: string;
}

export interface PromotionRecommendation {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  department: string;
  branch?: string;
  cycleId: string;
  currentDesignation: string;
  proposedDesignation: string;
  currentGrade?: string;
  proposedGrade?: string;
  currentSalary?: number;
  proposedSalary?: number;
  currentCTC: number;
  proposedCTC: number;
  meritPercentage: number;
  effectiveDate: string;
  justification: string;
  status: PromotionStatus;
  approvalChain: PromotionApprovalTier[];
  letterGenerated?: boolean;
  letterId?: string;
  createdAt: string;
  proposedDepartment?: string;
  proposedBranch?: string;
  proposedReportingManager?: string;
  proposedRole?: string;
  salaryRevisionId?: string;
  appliedToMasterAt?: string;
}

export type PerformanceCycleStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Active'
  | 'Review Period'
  | 'Closed'
  | 'Archived';

export interface PerformanceCycle {
  id: string;
  name: string;
  financialYear: string;
  startDate: string;
  endDate: string;
  goalSettingStart?: string;
  goalSettingDeadline?: string;
  q1ReviewDate?: string;
  q2ReviewDate?: string;
  q3ReviewDate?: string;
  q4ReviewDate?: string;
  annualReviewStart?: string;
  annualReviewDeadline?: string;
  status: PerformanceCycleStatus;
  appraisalFrequency?: string;
  currentQuarter?: string;
  quarterWeights?: {
    q1: number;
    q2: number;
    q3: number;
    q4: number;
  };
  componentWeights: {
    okr?: number;
    kpi?: number;
    manager?: number;
    feedback360?: number;
    okrWeight?: number;
    kpiWeight?: number;
    managerWeight?: number;
    feedback360Weight?: number;
    [key: string]: any;
  };
}

export interface PerformanceRatingScaleItem {
  scoreMin: number;
  scoreMax: number;
  label: string;
  code: string;
  color: string;
  badgeBg: string;
  description: string;
}

export interface PerformanceAuditLog {
  id: string;
  timestamp: string;
  actorId?: string;
  user: string;
  role: string;
  action: string;
  entity?: string;
  entityId?: string;
  employeeId: string;
  employeeName: string;
  details: string;
  oldValue?: string;
  newValue?: string;
}

export interface PerformanceNotification {
  id: string;
  title?: string;
  actionUrl?: string;
  recipientId: string;
  recipientRole: string;
  notificationType:
    | 'Goal Assigned'
    | 'Goal Deadline'
    | 'Review Available'
    | 'Review Due'
    | 'Review Submitted'
    | 'Disagreement Raised'
    | 'Feedback Requested'
    | 'Appraisal Completed'
    | 'Promotion Pending'
    | 'PIP Review Due';
  subject?: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  relatedEmployeeId?: string;
  relatedCycleId?: string;
  relatedRecordId?: string;
}
