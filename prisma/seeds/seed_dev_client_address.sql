-- 本地开发用：名称以 S 开头且地址为空的门店，补上瑞幸咖啡的地址
-- 这些门店来自本地库副本（S00010 / S20479 / S26426），地址为空会让
-- 工单详情、围栏/距离联调看不到地址；仅本地开发库使用，可重复执行。
UPDATE li_client
SET address1 = '天河区员岗横路16号天汇创意园D座一号大堂'
WHERE btrim(name1) LIKE 'S%'
  AND coalesce(btrim(address1), '') = ''
  AND coalesce(btrim(address2), '') = ''
  AND coalesce(btrim(address3), '') = '';
