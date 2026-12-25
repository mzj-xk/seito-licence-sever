-- 本地开发用员工数据（只写 mn_staff，不动其他旧表）
-- 生产/RDS 的邮箱由业务方补录；这里只为登录联调提供样本。
INSERT INTO mn_staff (code, name1, name2, short_name, email, status) VALUES
  ('0001018', 'Mike', NULL, 'Mike', 'mikemai@seitopos.com', 'R'),
  ('0001234', 'Zoey', NULL, 'Zoey', 'zoey@seitopos.com', 'R'),
  ('1001018', 'Mike111', NULL, 'Mike111', '1064276001@qq.com', 'R'),
  ('0001235', 'Zoey111', NULL, 'Zoey111', 'zhengjieyi@126.com', 'R'),
  ('0009999', 'NoEmail', NULL, 'NoEmail', NULL, 'R'),
  ('0008888', 'Inactive', NULL, 'Inactive', 'inactive@example.com', 'S')
ON CONFLICT (code) DO UPDATE SET
  name1 = EXCLUDED.name1,
  name2 = EXCLUDED.name2,
  short_name = EXCLUDED.short_name,
  email = EXCLUDED.email,
  status = EXCLUDED.status;
