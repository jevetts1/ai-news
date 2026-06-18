export interface UserInterestProfile {
  userId: string;
  interests: string[];
  sourceCategories: string[];
  interestSummary: string;
  completedAt: string;
  updatedAt: string;
}

export interface SaveInterestProfileInput {
  interests: string[];
  sourceCategories?: string[];
  interestSummary: string;
}
