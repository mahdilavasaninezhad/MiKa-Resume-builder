import { supabase } from "../../../shared/lib/supabase";
import type { AuthUser, Gender, UpdateProfileData } from "../types/auth.types";

type SupabaseUser = {
  id: string;
  email?: string;
  created_at: string;
  user_metadata: Record<string, unknown>;
};

export function mapUser(user: SupabaseUser): AuthUser {
  const metadata = user.user_metadata ?? {};
  const email = user.email ?? "";
  const username =
    typeof metadata.username === "string"
      ? metadata.username
      : email.split("@")[0] ?? "";

  return {
    id: user.id,
    username,
    email,
    displayName:
      typeof metadata.displayName === "string"
        ? metadata.displayName
        : username,
    phoneNumber:
      typeof metadata.phoneNumber === "string"
        ? metadata.phoneNumber
        : "",
    city: typeof metadata.city === "string" ? metadata.city : "",
    birthday:
      typeof metadata.birthday === "string" ? metadata.birthday : "",
    gender:
      metadata.gender === "male" || metadata.gender === "female"
        ? (metadata.gender as Gender)
        : "",
    avatarUrl:
      typeof metadata.avatarUrl === "string" &&
      /^https?:\/\//i.test(metadata.avatarUrl)
        ? metadata.avatarUrl
        : null,
    createdAt: user.created_at,
  };
}

export async function getSession(): Promise<AuthUser | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session ? mapUser(data.session.user) : null;
}

export async function registerUser(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        username: email.trim().split("@")[0],
        displayName: email.trim().split("@")[0],
      },
    },
  });

  if (error) throw error;

  return data.session ? mapUser(data.session.user) : null;
}

export async function loginUser(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) throw error;
  return mapUser(data.user);
}

export async function updateUserProfile(data: UpdateProfileData) {
  const { data: current, error: currentError } =
    await supabase.auth.getUser();
  if (currentError) throw currentError;

  const metadata: Record<string, unknown> = {
    ...current.user.user_metadata,
  };

  const previousAvatarUrl =
    typeof metadata.avatarUrl === "string" &&
    /^https?:\/\//i.test(metadata.avatarUrl)
      ? metadata.avatarUrl
      : null;

  if (
    typeof metadata.avatarUrl === "string" &&
    metadata.avatarUrl.startsWith("data:")
  ) {
    delete metadata.avatarUrl;
  }

  if (data.username !== undefined) metadata.username = data.username.trim();
  if (data.displayName !== undefined) metadata.displayName = data.displayName.trim();
  if (data.phoneNumber !== undefined) metadata.phoneNumber = data.phoneNumber.trim();
  if (data.city !== undefined) metadata.city = data.city.trim();
  if (data.birthday !== undefined) metadata.birthday = data.birthday;
  if (data.gender !== undefined) metadata.gender = data.gender;
  let uploadedAvatarPath: string | null = null;

  if (data.avatarFile) {
    if (!/^image\/(jpeg|png|webp)$/i.test(data.avatarFile.type)) {
      throw new Error("Choose a JPEG, PNG, or WebP image.");
    }

    if (data.avatarFile.size > 5 * 1024 * 1024) {
      throw new Error("Profile image must be 5 MB or smaller.");
    }

    const extension =
      data.avatarFile.type === "image/jpeg"
        ? "jpg"
        : data.avatarFile.type.split("/")[1];
    uploadedAvatarPath =
      `${current.user.id}/${crypto.randomUUID()}.${extension}`;

    const { data: uploaded, error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(uploadedAvatarPath, data.avatarFile, {
        cacheControl: "3600",
        contentType: data.avatarFile.type,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    metadata.avatarUrl = supabase.storage
      .from("avatars")
      .getPublicUrl(uploaded.path).data.publicUrl;
  } else if (data.avatarUrl !== undefined) {
    if (data.avatarUrl === null) {
      delete metadata.avatarUrl;
    } else {
      metadata.avatarUrl = data.avatarUrl;
    }
  }

  const attributes: {
    email?: string;
    password?: string;
    data: Record<string, unknown>;
  } = { data: metadata };

  if (data.email && data.email.trim() !== current.user.email) {
    attributes.email = data.email.trim().toLowerCase();
  }

  if (data.newPassword) attributes.password = data.newPassword;

  const { data: updated, error } = await supabase.auth.updateUser(attributes);
  if (error) {
    if (uploadedAvatarPath) {
      await supabase.storage.from("avatars").remove([uploadedAvatarPath]);
    }
    throw error;
  }

  if (
    previousAvatarUrl &&
    (data.avatarFile || data.avatarUrl === null)
  ) {
    const oldPath = getAvatarStoragePath(previousAvatarUrl);
    if (oldPath) {
      await supabase.storage.from("avatars").remove([oldPath]);
    }
  }

  return mapUser(updated.user);
}

function getAvatarStoragePath(publicUrl: string): string | null {
  const marker = "/storage/v1/object/public/avatars/";
  const index = publicUrl.indexOf(marker);
  if (index < 0) return null;

  try {
    return decodeURIComponent(publicUrl.slice(index + marker.length));
  } catch {
    return null;
  }
}

export async function verifyLocalPassword(
  userId: string,
  password: string,
) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (data.user.id !== userId || !data.user.email) return false;

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: data.user.email,
    password,
  });

  return !signInError;
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  if (!(await verifyLocalPassword(userId, currentPassword))) {
    throw new Error("Current password is incorrect.");
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function logoutUser() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
