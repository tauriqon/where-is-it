// Type definitions for 'where-is-it' (아 찾았다!)

export interface Space {
  id: string;
  user_id: string;
  group_id?: string;
  name: string;
  icon: string;
  created_at: string;
}

export interface StorageUnit {
  id: string;
  space_id: string;
  user_id: string;
  group_id?: string;
  name: string;
  icon: string;
  image_url?: string;
  created_at: string;
}

export interface Section {
  id: string;
  storage_id: string;
  user_id: string;
  group_id?: string;
  name: string;
  icon?: string;
  image_url?: string;
  created_at: string;
}

export interface Item {
  id: string;
  section_id: string;
  user_id: string;
  group_id?: string;
  name: string;
  description?: string;
  image_url?: string;
  quantity: number;
  tags: string[];
  created_at: string;
  updated_at: string;
  expiration_date?: string | null;
  is_private?: boolean;
  is_checked_out?: boolean;
  checked_out_by?: string | null;
  checked_out_at?: string | null;
  deleted_at?: string | null;
}

// Search result item with breadcrumb path
export interface SearchItemResult extends Item {
  space_name: string;
  space_icon: string;
  storage_name: string;
  storage_icon: string;
  section_name: string;
}

export interface UserSession {
  id: string;
  email?: string;
  is_anonymous: boolean;
}

export interface Group {
  id: string;
  code: string;
  owner_id: string;
  created_at: string;
  owner_name?: string | null;
  my_role?: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: string; // 'owner' | 'editor' | 'viewer' | 'member' (legacy member === editor)
  user_name?: string | null;
  created_at: string;
}

export interface GroupJoinRequest {
  id: string;
  group_id: string;
  requester_id: string;
  requester_name: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface GroupInvitation {
  id: string;
  group_id: string;
  code: string;
  created_by: string;
  status: 'active' | 'used' | 'expired';
  expires_at: string;
  used_by?: string | null;
  created_at: string;
}
