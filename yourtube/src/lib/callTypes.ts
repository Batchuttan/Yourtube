export interface PeerPermissions {
  canScreenShare: boolean;
  canChat: boolean;
}

export interface RoomPermissions {
  allowScreenShare: boolean;
  allowChat: boolean;
  allowParticipantUnmute: boolean;
  allowCoHostRecording: boolean;
}

export interface CallParticipant {
  socketId: string;
  peerId: string;
  userId: string;
  name: string;
  avatar?: string;
  role: "host" | "co-host" | "participant";
  micEnabled: boolean;
  cameraEnabled: boolean;
  isScreenSharing: boolean;
  handRaised: boolean;
  isSpeaking: boolean;
  isRecording?: boolean;
  connectionQuality: "excellent" | "good" | "fair" | "poor";
  e2eeSupported?: boolean;
  permissionDenied?: string | null;
  permissions: PeerPermissions;
  joinedAt: string;
}

export interface CallChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  type: "text" | "emoji" | "file" | "system";
  content: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileMimeType?: string;
  timestamp: string;
}

export interface RoomMetadata {
  roomId: string;
  title: string;
  callType: "one-to-one" | "group";
  hostId: string;
  hostName: string;
  coHostIds: string[];
  isLocked: boolean;
  maxParticipants: number;
  startedAt: string | null;
  e2eeEnabled: boolean;
  requiresAuth: boolean;
  hasPasscode: boolean;
  permissions: RoomPermissions;
  perUserPermissions: Record<string, PeerPermissions>;
  status: "scheduled" | "active" | "ended";
}

