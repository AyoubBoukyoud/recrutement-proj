export type ComplaintType = 'text' | 'voice';
export type ComplaintStatus = 'open' | 'in_review' | 'resolved';

export type Complaint = {
  id: number;
  type: ComplaintType;
  body: string | null;
  audio_path: string | null;
  /** Playable URL for a voice note, built server-side. */
  audio_url: string | null;
  status: ComplaintStatus;
  /** What an administrator wrote back — null while nobody has. */
  admin_response: string | null;
  responded_at: string | null;
  responded_by: { id: number; name: string | null } | null;
  /** A reply the candidate has not opened yet. Drives the badge. */
  has_unread_response: boolean;
  created_at: string;
};
