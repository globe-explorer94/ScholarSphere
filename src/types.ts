export type DocType = 'doc' | 'sheet' | 'slide' | 'note' | 'email';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  createdAt: string;
}

export interface Sphere {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  collaborators: string[]; // List of user emails
  color: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sphereId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  createdAt: string;
  isAi?: boolean;
}

export interface Document {
  id: string;
  title: string;
  type: DocType;
  content: string; // For slides, this will be JSON string of slides. For sheets, JSON string of rows.
  sphereId: string;
  ownerId: string;
  updatedAt: string;
  createdAt: string;
  metadata?: {
    to?: string;
    subject?: string;
  };
}

export interface ResearchItem {
  id: string;
  title: string;
  url?: string;
  snippet: string;
  sphereId: string;
  ownerId: string;
  createdAt: string;
}

export interface GoogleWorkspaceLink {
  id: string;
  title: string;
  url: string;
  type: 'doc' | 'sheet' | 'slide';
  sphereId: string;
  ownerId: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  sphereId: string;
  ownerId: string;
  assignedTo?: string; // email
  dueDate?: string;
  createdAt: string;
}

export interface Presence {
  id: string;
  userId: string;
  sphereId: string;
  displayName: string;
  photoURL: string;
  lastActive: string;
}

export interface Exam {
  id: string;
  title: string;
  date: string; // ISO string
  sphereId: string;
  ownerId: string;
  createdAt: string;
  studyPlan?: string; // AI generated markdown
}
