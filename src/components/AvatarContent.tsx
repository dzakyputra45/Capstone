import React from 'react';

/** Isi lingkaran avatar: foto kalau ada, kalau tidak huruf pertama nama. */
export const AvatarContent: React.FC<{ name?: string; photo?: string }> = ({ name, photo }) =>
  photo ? (
    <img src={photo} alt="" style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }} />
  ) : (
    <>{(name || 'P').charAt(0).toUpperCase()}</>
  );
