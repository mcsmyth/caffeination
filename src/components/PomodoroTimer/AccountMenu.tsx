import React, { useState } from 'react';
import {
  AlertCircle,
  Cloud,
  CloudOff,
  Loader2,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface AccountMenuProps {
  onOpenProfile: () => void;
  inline?: boolean;
}

/**
 * Profile pill shown ONLY for signed-in users.
 * Supports inline placement inside the unified top bar or fixed top-right fallback.
 */
export const AccountMenu: React.FC<AccountMenuProps> = ({ onOpenProfile, inline = false }) => {
  const {
    user,
    profile,
    isConfigured,
    syncState,
  } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);

  if (!isConfigured || !user) return null;

  const displayName =
    profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Account';
  const avatarUrl = !imgFailed ? profile?.photoURL || user.photoURL || '' : '';

  const renderSyncIndicator = () => {
    switch (syncState) {
      case 'syncing':
        return <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" aria-label="Syncing" />;
      case 'synced':
        return <Cloud className="w-3.5 h-3.5 text-emerald-400" aria-label="Synced" />;
      case 'offline':
        return <CloudOff className="w-3.5 h-3.5 text-white/50" aria-label="Offline" />;
      case 'error':
        return <AlertCircle className="w-3.5 h-3.5 text-red-400" aria-label="Sync error" />;
      default:
        return null;
    }
  };

  const button = (
    <button
      type="button"
      onClick={onOpenProfile}
      className="flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-md border border-white/15 text-white shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/70"
      aria-label="Open user profile"
      title={`Signed in as ${displayName} (${syncState})`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={displayName}
          onError={() => setImgFailed(true)}
          referrerPolicy="no-referrer"
          className="w-6 h-6 rounded-full object-cover ring-1 ring-white/30"
        />
      ) : (
        <span className="w-6 h-6 rounded-full bg-amber-500/90 text-white flex items-center justify-center text-xs font-bold">
          <UserIcon className="w-3.5 h-3.5" />
        </span>
      )}
      <span className="hidden sm:inline text-xs font-medium max-w-[110px] truncate">
        {displayName}
      </span>
      <span className="flex items-center" title={`Cloud sync: ${syncState}`}>
        {renderSyncIndicator()}
      </span>
    </button>
  );

  if (inline) {
    return button;
  }

  return (
    <div className="fixed top-4 right-4 z-30 flex flex-col items-end gap-2 max-w-[90vw]">
      {button}
    </div>
  );
};
