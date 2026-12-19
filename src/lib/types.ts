export type PetType = "cat" | "dog" | "other";
export type Personality = "clingy" | "gluttony" | "tsundere" | "quiet";
export type Role = "A" | "B";
export type TaskType = "feed" | "walk" | "chat";
export type AssignedRole = Role | "BOTH";
export type RoomStatus = "waiting" | "playing" | "settling" | "ended";
export type TaskStatus = "pending" | "completed";

export interface TaskOption {
  id: string;
  text: string;
}

export interface Room {
  id: string;
  code: string;
  pet_name: string;
  pet_type: PetType;
  personality: Personality;
  day: number;
  level: number;
  exp: number;
  hunger: number;
  mood: number;
  energy: number;
  intimacy: number;
  status: RoomStatus;
  expires_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  user_id: string;
  nickname: string;
  role: Role;
}

export interface CareTask {
  id: string;
  room_id: string;
  day: number;
  task_type: TaskType;
  title: string;
  prompt: string;
  assigned_role: AssignedRole;
  options: TaskOption[] | null;
  status: TaskStatus;
}

export interface Submission {
  id: string;
  task_id: string;
  room_id: string;
  player_id: string;
  choice: string | null;
  content: string | null;
  created_at: string;
}

export interface Diary {
  id: string;
  room_id: string;
  day: number;
  content: string;
  ai_comment: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  room_id: string;
  player_id: string;
  content: string;
  created_at: string;
}

export interface Unlock {
  room_id: string;
  item: string;
  unlocked_at: string;
}

export interface RoomEntry {
  roomId: string;
  playerId: string;
  code: string;
  role: Role;
}

export interface SeatInfo {
  role: Role;
  nickname: string;
}

export interface RoomSeats {
  roomId: string;
  code: string;
  petName: string;
  status: RoomStatus;
  seats: SeatInfo[];
}

export interface SubmitResult {
  status: "completed" | "waiting";
  task_type: TaskType;
}

export interface SettleResult {
  day: number;
  content: string;
  ai_comment: string | null;
  room: {
    level: number;
    exp: number;
    hunger: number;
    mood: number;
    energy: number;
    intimacy: number;
  };
}

export interface RoomState {
  room: Room;
  players: Player[];
  /** 当前天的 3 个任务 */
  tasks: CareTask[];
  /** 当前天任务的全部提交（RLS 允许成员互读） */
  submissions: Submission[];
  /** 全部宠物日记，按天倒序 */
  diaries: Diary[];
  messages: Message[];
  unlocks: Unlock[];
  me: Player | null;
}

export interface CreateRoomInput {
  petName: string;
  petType: PetType;
  personality: Personality;
  nickname: string;
}

export interface GameBackend {
  mode: "supabase" | "local";
  createRoom(input: CreateRoomInput): Promise<RoomEntry>;
  joinRoom(code: string, nickname: string): Promise<RoomEntry>;
  /** 查房间里的两个座位（仅真实联机模式提供：给换设备 / 主屏幕 App 恢复身份用） */
  roomSeats?(code: string): Promise<RoomSeats>;
  /** 用原角色认领座位（仅真实联机模式提供） */
  claimSeat?(code: string, role: Role): Promise<RoomEntry>;
  startGame(roomId: string): Promise<void>;
  submitCare(taskId: string, choice: string | null, content: string | null): Promise<SubmitResult>;
  settleDay(roomId: string, day: number): Promise<SettleResult>;
  nextDay(roomId: string): Promise<{ status: RoomStatus; day: number }>;
  fetchStateByCode(code: string): Promise<RoomState>;
  sendMessage(roomId: string, content: string): Promise<void>;
  /** 让 AI 写日记评语（失败时静默，前端用兜底文案） */
  requestDiaryAI(roomId: string, day: number): Promise<void>;
  subscribe(roomId: string, onChange: () => void): () => void;
}
