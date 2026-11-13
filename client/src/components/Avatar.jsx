import { useState } from 'react';
import { USER_STATUSES } from '../lib/constants.js';
import { initials } from '../lib/format.js';

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-7 text-[11px]',
  md: 'size-9 text-xs',
  lg: 'size-20 text-2xl',
};

export default function Avatar({ user, size = 'sm', showStatus = false, className = '', title }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = user.avatarUrl && !imageFailed;
  const statusDot = showStatus ? USER_STATUSES[user.status]?.dot : null;

  return (
    <span className={`relative inline-flex shrink-0 ${className}`} title={title ?? user.name}>
      <span
        className={`inline-flex items-center justify-center overflow-hidden rounded-full font-semibold text-white select-none ${SIZES[size]}`}
        style={{ backgroundColor: user.avatarColor }}
      >
        {showImage ? (
          <img
            src={user.avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="size-full object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          initials(user.name)
        )}
      </span>
      {statusDot && <span className={`absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-white ${statusDot}`} />}
    </span>
  );
}

export function AvatarStack({ users, size = 'xs', max = 4 }) {
  const visible = users.slice(0, max);
  const extra = users.length - visible.length;
  return (
    <span className="inline-flex items-center -space-x-0.5">
      {visible.map((user) => (
        <Avatar key={user.id} user={user} size={size} className="rounded-full ring-2 ring-white" />
      ))}
      {extra > 0 && (
        <span className="relative inline-flex size-6 items-center justify-center rounded-full bg-lane text-[10px] font-semibold text-muted ring-2 ring-white">
          +{extra}
        </span>
      )}
    </span>
  );
}
