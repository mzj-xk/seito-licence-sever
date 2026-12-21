--
-- PostgreSQL database dump
--

\restrict nm0plNPKlCFZqhROZewGuJK5etFW3V7viQteutLq4eZfqc2WiLxkbM78h4Y9an8

-- Dumped from database version 17.9
-- Dumped by pg_dump version 17.12 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: staff_leave_hour_rs; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.staff_leave_hour_rs AS (
	staff character(7),
	record_code character varying(8),
	type character varying(100),
	start_time timestamp without time zone,
	end_time timestamp without time zone
);


--
-- Name: staff_working_hour_rs; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.staff_working_hour_rs AS (
	staff character(7),
	working_date date,
	start_time time without time zone,
	end_time time without time zone,
	working_day double precision
);


--
-- Name: get_staff_incentive_working_hour(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_staff_incentive_working_hour(in_start_date text, in_end_date text) RETURNS SETOF public.staff_working_hour_rs
    LANGUAGE plpgsql
    AS $$ 
DECLARE
   test_rec staff_working_hour_rs;
BEGIN
   CREATE TEMP TABLE temp_staff_working_hour (
    staff character(7),
    working_date date,
    start_time time without time zone,
    end_time time without time zone
   );

   INSERT INTO temp_staff_working_hour 
   select code, working_date, 
   case when duty_start_time is null and general_hour = true then '09:00:00'::time 
   when duty_start_time is null and general_hour = false then '10:00:00'::time
   else duty_start_time end, 
   case when duty_start_time is null and general_hour = true and sat_type='HD' and to_char(working_date,'D')='7' then '13:00:00'::time 
   when duty_start_time is null and general_hour = true  then '18:00:00'::time 
   when duty_start_time is null and general_hour = false and sat_type='HD' and to_char(working_date,'D')='7' then '14:00:00'::time 
   when duty_start_time is null and general_hour = false then '19:00:00'::time
   when duty_start_time is not null and sat_type='HD' and to_char(working_date,'D')='7' then duty_start_time+ interval '4 hours'
      else duty_start_time+ interval '9 hours' end      
   from mn_staff 
cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
   where status='N';

		delete from temp_staff_working_hour using(
		select mn_staff.code as staff, working_date      
		   from mn_staff 
		cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
		inner join  mn_duty_record dr on dr.date=working_date left join mn_duty_record_detail drd on dr.code=drd.duty_code and  mn_staff.code= drd.staff 
		 where drd.code is null) temp where temp_staff_working_hour.staff=temp.staff and temp_staff_working_hour.working_date=temp.working_date;

		delete from temp_staff_working_hour using mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type='FU';

		delete from temp_staff_working_hour using (
		select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.type<>'AC' and lr.type<>'SL' and lr.type<>'SO' and lr.code=lrd.leave_code and day_type<>'HR' and mark_delete = false
		) temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type='FU';
            

FOR test_rec IN select staff, mn_working_hour.start_date + generate_series(0, mn_working_hour.end_date - mn_working_hour.start_date) as working_date,start_time, end_time  from mn_working_hour where (start_date, end_date) OVERLAPS (in_start_date::date, in_end_date::date) or start_date=in_start_date::date or end_date=in_start_date::date or start_date=in_end_date::date or end_date=in_end_date::date order by start_date, end_date desc  LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		FOR test_rec IN select staff, duty_date as working_date,start_time, end_time  from mn_duty_request where verify_staff is not null LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type<>'FU';


		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  (select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.type<>'AC' and lr.type<>'SL' and lr.type<>'SO' and lr.code=lrd.leave_code and day_type<>'HR' and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type<>'FU';

		update temp_staff_working_hour set start_time=
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp_staff_working_hour.start_time
		end
		, 
		end_time= 
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp_staff_working_hour.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp.start_time
		end

		from  (select staff, date, day_type, start_time, end_time from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.type<>'AC' and lr.type<>'SL' and lr.type<>'SO' and lr.code=lrd.leave_code and day_type='HR' and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date;


   FOR test_rec IN SELECT *, case when (start_time  + interval '4 hours')<end_time then 1 else 0.5 end FROM temp_staff_working_hour LOOP
      RETURN NEXT test_rec;
   END LOOP;
   
   DROP TABLE temp_staff_working_hour;
   RETURN;
END;
$$;


--
-- Name: get_staff_working_hour(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_staff_working_hour(in_start_date text, in_end_date text) RETURNS SETOF public.staff_working_hour_rs
    LANGUAGE plpgsql
    AS $$ 
DECLARE
   test_rec staff_working_hour_rs;
BEGIN
   CREATE TEMP TABLE temp_staff_working_hour (
    staff character(7),
    working_date date,
    start_time time without time zone,
    end_time time without time zone
   );

   INSERT INTO temp_staff_working_hour 
   select code, working_date, 
   case when duty_start_time is null and general_hour = true then '09:00:00'::time 
   when duty_start_time is null and general_hour = false then '10:00:00'::time
   else duty_start_time end, 
   case when duty_start_time is null and general_hour = true and sat_type='HD' and to_char(working_date,'D')='7' then '13:00:00'::time 
   when duty_start_time is null and general_hour = true  then '18:00:00'::time 
   when duty_start_time is null and general_hour = false and sat_type='HD' and to_char(working_date,'D')='7' then '14:00:00'::time 
   when duty_start_time is null and general_hour = false then '19:00:00'::time
   when duty_start_time is not null and sat_type='HD' and to_char(working_date,'D')='7' then duty_start_time+ interval '4 hours'
      else duty_start_time+ interval '9 hours' end      
   from mn_staff 
cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
  where status='N';

		delete from temp_staff_working_hour using(
		select mn_staff.code as staff, working_date      
		   from mn_staff 
		cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
		inner join  mn_duty_record dr on dr.date=working_date left join mn_duty_record_detail drd on dr.code=drd.duty_code and  mn_staff.code= drd.staff 
		 where drd.code is null) temp where temp_staff_working_hour.staff=temp.staff and temp_staff_working_hour.working_date=temp.working_date;

		delete from temp_staff_working_hour using mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type='FU';

		delete from temp_staff_working_hour using (
		select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type<>'HR' and mark_delete=false
		) temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type='FU';

		FOR test_rec IN select staff, mn_working_hour.start_date + generate_series(0, mn_working_hour.end_date - mn_working_hour.start_date) as working_date,start_time, end_time  from mn_working_hour where (start_date, end_date) OVERLAPS (in_start_date::date, in_end_date::date) or start_date=in_start_date::date or end_date=in_start_date::date or start_date=in_end_date::date or end_date=in_end_date::date order by start_date, end_date desc  LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		FOR test_rec IN select staff, duty_date as working_date,start_time, end_time  from mn_duty_request where verify_staff is not null LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type<>'FU';


		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  (select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type<>'HR'  and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type<>'FU';

		update temp_staff_working_hour set start_time=
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp_staff_working_hour.start_time
		end
		, 
		end_time= 
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp_staff_working_hour.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp.start_time
		end

		from  (select staff, date, day_type, start_time, end_time from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type='HR'  and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date;


   FOR test_rec IN SELECT *, case when (start_time  + interval '4 hours')<end_time then 1 else 0.5 end FROM temp_staff_working_hour LOOP
      RETURN NEXT test_rec;
   END LOOP;

   DROP TABLE temp_staff_working_hour;
   RETURN;
END;
$$;


--
-- Name: get_staff_working_hour2(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_staff_working_hour2(in_start_date text, in_end_date text) RETURNS SETOF public.staff_working_hour_rs
    LANGUAGE plpgsql
    AS $$ 
DECLARE
   test_rec staff_working_hour_rs;
BEGIN
   CREATE TEMP TABLE temp_staff_working_hour (
    staff character(7),
    working_date date,
    start_time time without time zone,
    end_time time without time zone
   );

   INSERT INTO temp_staff_working_hour 
   select code, working_date, 
   case when duty_start_time is null and general_hour = true then '09:00:00'::time 
   when duty_start_time is null and general_hour = false then '10:00:00'::time
   else duty_start_time end, 
   case when duty_start_time is null and general_hour = true and sat_type='HD' and to_char(working_date,'D')='7' then '13:00:00'::time 
   when duty_start_time is null and general_hour = true  then '18:00:00'::time 
   when duty_start_time is null and general_hour = false and sat_type='HD' and to_char(working_date,'D')='7' then '14:00:00'::time 
   when duty_start_time is null and general_hour = false then '19:00:00'::time
   when duty_start_time is not null and sat_type='HD' and to_char(working_date,'D')='7' then duty_start_time+ interval '4 hours'
      else duty_start_time+ interval '9 hours' end      
   from mn_staff 
cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
  where status='N';

		delete from temp_staff_working_hour using(
		select mn_staff.code as staff, working_date      
		   from mn_staff 
		cross join    (select in_start_date::date  + generate_series(0, (in_end_date::date) - (in_start_date::date)) as working_date) temp
		inner join  mn_duty_record dr on dr.date=working_date left join mn_duty_record_detail drd on dr.code=drd.duty_code and  mn_staff.code= drd.staff 
		 where drd.code is null) temp where temp_staff_working_hour.staff=temp.staff and temp_staff_working_hour.working_date=temp.working_date;

		delete from temp_staff_working_hour using mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type='FU';

		delete from temp_staff_working_hour using (
		select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type<>'HR' and mark_delete=false
		) temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type='FU';

		FOR test_rec IN select staff, mn_working_hour.start_date + generate_series(0, mn_working_hour.end_date - mn_working_hour.start_date) as working_date,start_time, end_time  from mn_working_hour where (start_date, end_date) OVERLAPS (in_start_date::date, in_end_date::date) or start_date=in_start_date::date or end_date=in_start_date::date or start_date=in_end_date::date or end_date=in_end_date::date order by start_date, end_date desc  LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		FOR test_rec IN select staff, duty_date as working_date,start_time, end_time  from mn_duty_request where verify_staff is not null LOOP
			update temp_staff_working_hour set start_time = test_rec.start_time, end_time = test_rec.end_time where staff=test_rec.staff and working_date=test_rec.working_date; 
		END LOOP;

		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  mn_shift_record  
		where temp_staff_working_hour.staff=mn_shift_record.staff 
		and temp_staff_working_hour.working_date=mn_shift_record.date
		and mn_shift_record.day_type<>'FU';


		update temp_staff_working_hour set start_time=
		case 
		when day_type='PM' then start_time
		when day_type='AM'then end_time- interval '4 hours'
		end
		, 
		end_time= 
		case 
		when day_type='PM' then start_time+ interval '4 hours'
		when day_type='AM'then end_time
		end

		from  (select staff, date, day_type from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type<>'HR'  and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date
		and temp.day_type<>'FU';

		update temp_staff_working_hour set start_time=
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp_staff_working_hour.start_time
		else
		temp_staff_working_hour.start_time
		end
		
		, 
		end_time= 
		case 
		when temp_staff_working_hour.start_time= temp.start_time then temp_staff_working_hour.end_time
		when temp_staff_working_hour.end_time= temp.end_time then temp.start_time
		else
		temp_staff_working_hour.end_time
		end

		from  (select staff, date, day_type, start_time, end_time from mn_leave_record lr inner join mn_leave_record_detail lrd on lr.code=lrd.leave_code and day_type='HR'  and mark_delete=false) as temp  
		where temp_staff_working_hour.staff=temp.staff 
		and temp_staff_working_hour.working_date=temp.date;

   FOR test_rec IN SELECT *, case when (start_time  + interval '4 hours')<end_time then 1 else 0.5 end FROM temp_staff_working_hour LOOP
      RETURN NEXT test_rec;
   END LOOP;

   DROP TABLE temp_staff_working_hour;
   RETURN;
END;
$$;


--
-- Name: p_compute_item(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.p_compute_item() RETURNS trigger
    LANGUAGE plpgsql
    AS $$BEGIN IF NEW.item IS NOT NULL THEN NEW.compute_item := NEW.item; ELSIF NEW.item_group IS NOT NULL THEN NEW.compute_item := NEW.item_group; END IF; RETURN NEW; END; $$;


--
-- Name: p_compute_outlet(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.p_compute_outlet() RETURNS trigger
    LANGUAGE plpgsql
    AS $$BEGIN IF NEW.all_outlet THEN NEW.compute_outlet := '00000'; ELSIF NEW.outlet IS NOT NULL THEN NEW.compute_outlet := NEW.outlet; END IF; RETURN NEW; END; $$;


--
-- Name: p_last_update_time(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.p_last_update_time() RETURNS trigger
    LANGUAGE plpgsql
    AS $$BEGIN NEW.last_update_time := now(); RETURN NEW; END; $$;


--
-- Name: p_numeric(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.p_numeric(value text) RETURNS numeric
    LANGUAGE plpgsql
    AS $_$
DECLARE isnumeric BOOLEAN; 
BEGIN 
SELECT (value  ~ '^[0-9]+$' or value  ~ '^[0-9]+[\\.][0-9]+$') INTO isnumeric ;
IF isnumeric  then 
return cast(value  as numeric);
else
return 0;
end IF;
END; 
$_$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: chain; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chain (
    code character(8) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    url character varying(60),
    color character(6)
);


--
-- Name: li_client; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client (
    code character(6) NOT NULL,
    office_code character(6),
    name1 character varying(200),
    name2 character varying(200),
    bill_name character varying(200),
    tel character varying(30),
    fax character varying(20),
    email character varying(60),
    type character(1),
    status character(1),
    br_code character varying(30),
    br_expire_date date,
    handled_by character varying(200),
    start_use_date date,
    closed_date date,
    system_used text,
    remarks text,
    address1 character varying(60),
    address2 character varying(60),
    address3 character varying(60),
    region character(3),
    country character(3),
    zip character(10),
    warranty_num character varying(50),
    old_warranty_end_date date,
    warranty_start_date date,
    warranty_end_date date,
    warranty_terms text,
    warranty_contract_hour double precision,
    warranty_hour_bal double precision,
    warranty_handled_by character varying(200),
    quotation_num character varying(50),
    invoice_num character varying(50),
    salesman character varying(200),
    project_num character varying(20),
    projectman character varying(200),
    install_date date,
    use_date date,
    hasp_type character(5),
    hasp_code character(10),
    software_remarks text,
    deposit_receive_date date,
    second_payment_receive_date date,
    special_approved_by character(7),
    special_approved_on timestamp without time zone,
    normal_service_start time without time zone,
    normal_service_end time without time zone,
    holiday_service_start time without time zone,
    holiday_service_end time without time zone,
    warranty_type character(2),
    payment_terms character(1),
    credit_limit double precision,
    bussiness_type character(2),
    delivery_cod boolean,
    receipt_num_deposit character varying(20),
    receipt_num_2nd_payment character varying(20),
    allow_add_hardware_serial boolean DEFAULT true NOT NULL,
    project_remark text,
    last_warranty_type character(2),
    warranty_grace_period_code character(1) DEFAULT 'A'::bpchar NOT NULL,
    job_count_service boolean DEFAULT false,
    on_site_job_count_bal integer DEFAULT 0,
    remote_job_count_bal integer DEFAULT 0,
    on_site_job_count integer DEFAULT 0,
    remote_job_count integer DEFAULT 0,
    web_login_alias character varying(20),
    web_report_period character(1),
    warranty_remark text,
    credit_day smallint,
    credit_remark text,
    broadband_company character(3),
    broadband_expiry date,
    remote_method1 character(3),
    remote_method1_port integer,
    remote_method2 character(3),
    remote_method2_port integer,
    fix_ip boolean,
    remote_contact character varying(100),
    remote_remark text,
    mtr_station_1 smallint,
    mtr_station_2 smallint,
    light_rail_station smallint,
    stop_service boolean DEFAULT false,
    delivery_cod_date date,
    project_type character varying(10),
    bussiness_partner_code character varying(6),
    damage_rank double precision,
    sms_alias character varying(20),
    check_octopus boolean DEFAULT false,
    bill_location character(2),
    hasp_expiry_date date,
    hasp_auto_update boolean DEFAULT false,
    licence_code character(7),
    monitor_passkey character varying(50),
    allow_register boolean DEFAULT false,
    allow_connect boolean DEFAULT false,
    contact_date date,
    stop_service_remark text DEFAULT ''::text,
    ma_name character varying(200),
    hasp_count_as_five boolean DEFAULT false,
    warranty_invoice_no character varying(50),
    chain_code character varying(50),
    expected_close_date date,
    license_limit smallint DEFAULT 0,
    loan_license_default_periods smallint DEFAULT 0,
    kwxyz_user smallint DEFAULT 1,
    grace_period smallint,
    force_subscription_check boolean,
    grace_period_per_call boolean
);


--
-- Name: china_client_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.china_client_view AS
 SELECT code,
    office_code,
    name1,
    name2,
    bill_name,
    tel,
    fax,
    email,
    type,
    status,
    br_code,
    br_expire_date,
    handled_by,
    start_use_date,
    closed_date,
    system_used,
    remarks,
    address1,
    address2,
    address3,
    region,
    country,
    zip,
    warranty_num,
    old_warranty_end_date,
    warranty_start_date,
    warranty_end_date,
    warranty_terms,
    warranty_contract_hour,
    warranty_hour_bal,
    warranty_handled_by,
    quotation_num,
    invoice_num,
    salesman,
    project_num,
    projectman,
    install_date,
    use_date,
    hasp_type,
    hasp_code,
    software_remarks,
    deposit_receive_date,
    second_payment_receive_date,
    special_approved_by,
    special_approved_on,
    normal_service_start,
    normal_service_end,
    holiday_service_start,
    holiday_service_end,
    warranty_type,
    payment_terms,
    credit_limit,
    bussiness_type,
    delivery_cod,
    receipt_num_deposit,
    receipt_num_2nd_payment,
    allow_add_hardware_serial,
    project_remark,
    last_warranty_type,
    warranty_grace_period_code,
    job_count_service,
    on_site_job_count_bal,
    remote_job_count_bal,
    on_site_job_count,
    remote_job_count,
    web_login_alias,
    web_report_period,
    warranty_remark,
    credit_day,
    credit_remark
   FROM ( SELECT li_client.code,
            li_client.office_code,
            li_client.name1,
            li_client.name2,
            li_client.bill_name,
            li_client.tel,
            li_client.fax,
            li_client.email,
            li_client.type,
            li_client.status,
            li_client.br_code,
            li_client.br_expire_date,
            li_client.handled_by,
            li_client.start_use_date,
            li_client.closed_date,
            li_client.system_used,
            li_client.remarks,
            li_client.address1,
            li_client.address2,
            li_client.address3,
            li_client.region,
            li_client.country,
            li_client.zip,
            li_client.warranty_num,
            li_client.old_warranty_end_date,
            li_client.warranty_start_date,
            li_client.warranty_end_date,
            li_client.warranty_terms,
            li_client.warranty_contract_hour,
            li_client.warranty_hour_bal,
            li_client.warranty_handled_by,
            li_client.quotation_num,
            li_client.invoice_num,
            li_client.salesman,
            li_client.project_num,
            li_client.projectman,
            li_client.install_date,
            li_client.use_date,
            li_client.hasp_type,
            li_client.hasp_code,
            li_client.software_remarks,
            li_client.deposit_receive_date,
            li_client.second_payment_receive_date,
            li_client.special_approved_by,
            li_client.special_approved_on,
            li_client.normal_service_start,
            li_client.normal_service_end,
            li_client.holiday_service_start,
            li_client.holiday_service_end,
            li_client.warranty_type,
            li_client.payment_terms,
            li_client.credit_limit,
            li_client.bussiness_type,
            li_client.delivery_cod,
            li_client.receipt_num_deposit,
            li_client.receipt_num_2nd_payment,
            li_client.allow_add_hardware_serial,
            li_client.project_remark,
            li_client.last_warranty_type,
            li_client.warranty_grace_period_code,
            li_client.job_count_service,
            li_client.on_site_job_count_bal,
            li_client.remote_job_count_bal,
            li_client.on_site_job_count,
            li_client.remote_job_count,
            li_client.web_login_alias,
            li_client.web_report_period,
            li_client.warranty_remark,
            li_client.credit_day,
            li_client.credit_remark
           FROM public.li_client
          WHERE ((li_client.type = 'S'::bpchar) AND (li_client.country = 'CHA'::bpchar))) china_client;


--
-- Name: li_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item (
    key_code character(8) NOT NULL,
    serial_num character varying(100),
    model_code character varying(16),
    date_in_office date,
    date_out_stock date,
    out_stock_by character(7),
    end_date date,
    status character(2),
    remarks text,
    supplier_dn character varying(20),
    supplier_dn_key_code character(8),
    provided_by character(2),
    write_off_code character(8),
    waiting_approval boolean,
    item_type character(2),
    supplier_warranty_start date,
    supplier_warranty_end date,
    demo_unit boolean,
    fixed_asset_num character varying(20),
    office_location character varying(30),
    equipment_num character(6),
    client_code character(6),
    document_type character(2),
    document_num character varying(8),
    last_status character(2)
);


--
-- Name: li_location; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_location (
    code character(8) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: li_model; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_model (
    code character varying(16) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    brand_code character varying(10),
    equipment_type_code character varying(16),
    version character varying(20),
    stock smallint,
    start_date date,
    discontinue_date date,
    min_stock smallint,
    max_stock smallint,
    active_level smallint,
    remarks text,
    warranty_month smallint,
    large_file_name character varying(200),
    small_file_name character varying(200),
    standard_selling_price double precision,
    max_discount double precision,
    warranty_start_equal_start_use boolean,
    need_rfid boolean,
    reserve_stock smallint,
    onloan_stock smallint,
    require_serial boolean,
    inhouse_stock integer DEFAULT 0,
    demo_unit boolean,
    power_consumption smallint,
    dimension_height smallint,
    dimension_width smallint,
    dimension_depth smallint,
    power_count smallint,
    utp_count smallint,
    project_remarks text,
    damage_rank double precision,
    verify_by character(7),
    verify_on timestamp without time zone,
    required_height smallint,
    required_width smallint,
    required_depth smallint,
    not_use_in_new_ref boolean,
    delivery_points double precision DEFAULT 0,
    pm_points double precision DEFAULT 0,
    inhouse_points double precision DEFAULT 0,
    seito_module smallint,
    ma_labour_only double precision DEFAULT 0,
    ma_labour_part double precision DEFAULT 0,
    ma_gift boolean DEFAULT false,
    ma_remark text DEFAULT ''::text,
    subscription_type smallint
);


--
-- Name: li_service_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record (
    sr_number character(8) NOT NULL,
    job_number character(10),
    client_code character(6),
    create_staff character(7),
    handle_staff character(7),
    arr_datetime timestamp without time zone,
    dept_datetime timestamp without time zone,
    pay_received boolean,
    part_total double precision,
    create_datetime timestamp without time zone,
    job_create_staff character(7),
    job_create_datetime timestamp without time zone,
    approval character(2),
    charge_hours smallint,
    remark text,
    approval_by character(7),
    reset_charge_by character(7),
    reset_charge_datetime timestamp without time zone,
    approval_datetime timestamp without time zone,
    charge_amt double precision,
    dn_num character varying(50),
    dn_amt double precision,
    free_hours smallint,
    charge_type character(2) DEFAULT 'HR'::bpchar,
    auto_sign_out boolean,
    follow_up text,
    late_input_reason text,
    travelling_incentive_point double precision,
    input_incentive_point double precision,
    problem_incentive_point double precision,
    working_incentive_point double precision,
    delivery_incentive_point double precision,
    pm_incentive_point double precision,
    incentive_point double precision,
    incentive_verify_by character(7),
    incentive_verify_datetime timestamp without time zone,
    pi_number character varying(50)
);


--
-- Name: li_service_record_inhouse_col; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_inhouse_col (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    model_num character varying(16),
    serial_num character varying(100),
    "position" text,
    inhouse_num character varying(8),
    remark text,
    location character(8),
    line smallint,
    location_additional character varying(10),
    part_code character varying(16),
    sr_problem_code character(8),
    item_key_code character(8),
    collect_reason_code character(3)
);


--
-- Name: li_service_record_onloan_lend; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_onloan_lend (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    equ_num character(8),
    model_num character varying(16),
    serial_num character varying(100),
    part_code character varying(16),
    "position" text,
    location character(8),
    line smallint,
    location_additional character varying(10),
    sr_problem_code character(8),
    item_key_code character(8)
);


--
-- Name: li_service_record_problem; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_problem (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    model_num character varying(16),
    serial_num character varying(100),
    problem_item character(8),
    problem_cause character(8),
    "position" character(8),
    remark text,
    location character(8),
    problem_set character(8),
    line smallint,
    location_additional character varying(10),
    equipment_num character(6),
    item_key_code character(8),
    default_incentive_point double precision,
    adjust_incentive_point double precision,
    count_incentive boolean,
    incentive_type character(2) DEFAULT 'PR'::bpchar,
    delivery_part_code character varying(16),
    printer_box boolean DEFAULT false
);


--
-- Name: li_system_position; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_system_position (
    code character(8) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: mn_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff (
    code character(7) NOT NULL,
    password text,
    name1 character varying(60),
    name2 character varying(60),
    birth character varying(10),
    sex character(1),
    id text,
    tel1 character varying(20),
    tel2 character varying(20),
    add1_1 character varying(60),
    add1_2 character varying(60),
    add1_3 character varying(60),
    region1 character(3),
    zip1 character(10),
    add2_1 character varying(60),
    add2_2 character varying(60),
    add2_3 character varying(60),
    region2 character(3),
    zip2 character(10),
    country character(3),
    contract character varying(10),
    e_contact character varying(20),
    e_tel character varying(20),
    email character varying(60),
    outlet character(5),
    dept character(3),
    post character(3),
    salary_type character varying(4),
    salary double precision,
    hour_rate double precision,
    in_date date,
    in_outlet character(5),
    in_dept character(3),
    in_post character(3),
    in_salary double precision,
    status character(1),
    status_datetime timestamp without time zone,
    education text,
    bank_acc character varying(20),
    mpf_number character varying(20),
    year_leave double precision,
    month_leave double precision,
    tips_part double precision,
    double_pay double precision,
    bonus double precision,
    allowance1 double precision,
    allowance2 double precision,
    allowance3 double precision,
    intro character varying(20),
    remark1 text,
    remark2 text,
    remark3 text,
    last_job1 character varying(20),
    last_job2 character varying(20),
    card_code character varying(12),
    active_from_date date,
    active_to_date date,
    free_quota_def double precision,
    free_quota_type character(1),
    last_reset_date date,
    job_title character varying(100),
    marital_status character(2),
    probat_end_date date,
    general_hour boolean,
    sat_type character(2),
    al_balance double precision,
    ot_balance double precision,
    travelling character varying(60),
    birthday date,
    halfday_al_bal smallint,
    sms_tel character varying(20),
    halfday_ot_bal smallint,
    office_location character(2),
    home_to_office_time smallint,
    home_to_office_fare double precision,
    office_to_home_time smallint,
    office_to_home_fare double precision,
    duty_start_time time without time zone,
    check_lapse_hour boolean DEFAULT false,
    short_name character varying(60),
    travel_insurance_expiry_date date,
    team character(3),
    view_io boolean DEFAULT true
);


--
-- Name: client_collected_item_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.client_collected_item_view AS
 SELECT collected_item.client_code,
    li_client.name1 AS client_name1,
    li_client.name2 AS client_name2,
    collected_item.key_code AS collected_item_key_code,
    collected_item.model_code AS collected_model_code,
    collected_model.desc1 AS collected_model_desc1,
    collected_model.desc2 AS collected_model_desc2,
    collected_item.serial_num AS collected_serial_num,
    collected_item."position" AS collected_position,
    collected_system_position.desc1 AS collected_system_position_desc1,
    collected_system_position.desc2 AS collected_system_position_desc2,
    collected_item.location AS collected_location,
    collected_location.desc1 AS collected_location_desc1,
    collected_location.desc2 AS collected_location_desc2,
    collected_item.location_additional AS collected_location_additional,
    collected_item.arr_datetime AS collected_datetime,
    collected_item.sr_number AS collected_sr_number,
    collected_item.handle_staff AS collected_staff,
    collected_staff.name1 AS collected_staff_name1,
    collected_staff.name2 AS collected_staff_name2,
    onloan_equipment.key_code AS onloan_item_key_code,
    onloan_equipment.equipment_num AS onloan_equipment_num,
    onloan_equipment.model_code AS onloan_model_code,
    onloan_model.desc1 AS onloan_model_desc1,
    onloan_model.desc2 AS onloan_model_desc2,
    onloan_equipment.serial_num AS onloan_serial_num,
    onloan_equipment.arr_datetime AS onloan_datetime,
    onloan_equipment.sr_number AS onloan_sr_number,
    onloan_equipment.handle_staff AS onloan_staff,
    onloan_staff.name1 AS onloan_staff_name1,
    onloan_staff.name2 AS onloan_staff_name2
   FROM ((((((((( SELECT li_item.key_code,
            li_item.model_code,
            li_item.serial_num,
            li_item.client_code,
            li_service_record_inhouse_col."position",
            li_service_record_inhouse_col.location,
            li_service_record_inhouse_col.location_additional,
            li_service_record.arr_datetime,
            li_service_record.sr_number,
            li_service_record.handle_staff
           FROM ((((public.li_item
             LEFT JOIN ( SELECT max(li_service_record_inhouse_col_1.code) AS inhouse_col_code,
                    li_service_record_inhouse_col_1.item_key_code
                   FROM public.li_service_record_inhouse_col li_service_record_inhouse_col_1
                  WHERE (li_service_record_inhouse_col_1.item_key_code IS NOT NULL)
                  GROUP BY li_service_record_inhouse_col_1.item_key_code) last_inhouse_col ON (((li_item.key_code = last_inhouse_col.item_key_code) AND (li_item.item_type = 'SA'::bpchar))))
             LEFT JOIN public.li_service_record_inhouse_col ON (((last_inhouse_col.item_key_code = li_service_record_inhouse_col.item_key_code) AND (last_inhouse_col.inhouse_col_code = li_service_record_inhouse_col.code))))
             LEFT JOIN public.li_service_record_problem ON ((li_service_record_problem.code = li_service_record_inhouse_col.sr_problem_code)))
             LEFT JOIN public.li_service_record ON ((li_service_record.sr_number = li_service_record_inhouse_col.sr_number)))
          WHERE (((li_item.status = 'IH'::bpchar) OR (li_item.status = 'CD'::bpchar)) AND (li_item.item_type = 'SA'::bpchar))) collected_item
     LEFT JOIN ( SELECT li_item.key_code,
            li_item.model_code,
            li_item.serial_num,
            li_item.equipment_num,
            li_service_record_onloan_lend.item_key_code AS collected_item_key_code,
            li_service_record.arr_datetime,
            li_service_record.sr_number,
            li_service_record.handle_staff
           FROM (((public.li_item
             LEFT JOIN ( SELECT max(li_service_record_onloan_lend_1.code) AS code,
                    li_service_record_onloan_lend_1.equ_num
                   FROM public.li_service_record_onloan_lend li_service_record_onloan_lend_1
                  WHERE ((li_service_record_onloan_lend_1.equ_num IS NOT NULL) AND (li_service_record_onloan_lend_1.item_key_code IS NOT NULL))
                  GROUP BY li_service_record_onloan_lend_1.equ_num) last_onloan_lend ON ((li_item.equipment_num = last_onloan_lend.equ_num)))
             LEFT JOIN public.li_service_record_onloan_lend ON ((last_onloan_lend.code = li_service_record_onloan_lend.code)))
             LEFT JOIN public.li_service_record ON ((li_service_record.sr_number = li_service_record_onloan_lend.sr_number)))
          WHERE ((li_item.status = 'OL'::bpchar) AND (li_service_record_onloan_lend.item_key_code IS NOT NULL))) onloan_equipment ON ((collected_item.key_code = onloan_equipment.collected_item_key_code)))
     LEFT JOIN public.li_client ON ((li_client.code = collected_item.client_code)))
     LEFT JOIN public.li_model collected_model ON (((collected_model.code)::text = (collected_item.model_code)::text)))
     LEFT JOIN public.mn_staff collected_staff ON ((collected_staff.code = collected_item.handle_staff)))
     LEFT JOIN public.li_system_position collected_system_position ON (((collected_system_position.code)::text = collected_item."position")))
     LEFT JOIN public.li_location collected_location ON ((collected_location.code = collected_item.location)))
     LEFT JOIN public.li_model onloan_model ON (((onloan_model.code)::text = (onloan_equipment.model_code)::text)))
     LEFT JOIN public.mn_staff onloan_staff ON ((onloan_staff.code = onloan_equipment.handle_staff)))
  ORDER BY collected_item.client_code, collected_item.key_code;


--
-- Name: client_onloan_item_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.client_onloan_item_view AS
 SELECT ((collected_item.key_code)::text || (
        CASE
            WHEN (onloan_equipment.equipment_num IS NULL) THEN ''::bpchar
            ELSE onloan_equipment.equipment_num
        END)::text) AS id,
    li_client.code AS client_code,
    li_client.name1 AS client_name1,
    li_client.name2 AS client_name2,
    collected_item.key_code AS collected_item_key_code,
    collected_item.model_code AS collected_model_code,
    collected_model.desc1 AS collected_model_desc1,
    collected_model.desc2 AS collected_model_desc2,
    collected_item.serial_num AS collected_serial_num,
    collected_item."position" AS collected_position,
    collected_system_position.desc1 AS collected_system_position_desc1,
    collected_system_position.desc2 AS collected_system_position_desc2,
    collected_item.location AS collected_location,
    collected_location.desc1 AS collected_location_desc1,
    collected_location.desc2 AS collected_location_desc2,
    collected_item.location_additional AS collected_location_additional,
    collected_item.arr_datetime AS collected_datetime,
    collected_item.sr_number AS collected_sr_number,
    collected_item.handle_staff AS collected_staff,
    collected_staff.name1 AS collected_staff_name1,
    collected_staff.name2 AS collected_staff_name2,
    onloan_equipment.key_code AS onloan_item_key_code,
    onloan_equipment.equipment_num AS onloan_equipment_num,
    onloan_equipment.model_code AS onloan_model_code,
    onloan_model.desc1 AS onloan_model_desc1,
    onloan_model.desc2 AS onloan_model_desc2,
    onloan_equipment.serial_num AS onloan_serial_num,
    onloan_equipment.arr_datetime AS onloan_datetime,
    onloan_equipment.sr_number AS onloan_sr_number,
    onloan_equipment.handle_staff AS onloan_staff,
    onloan_staff.name1 AS onloan_staff_name1,
    onloan_staff.name2 AS onloan_staff_name2
   FROM ((((((((( SELECT li_item.key_code,
            li_item.status AS item_status,
            li_item.model_code,
            li_item.serial_num,
            li_item.client_code,
            li_service_record_inhouse_col."position",
            li_service_record_inhouse_col.location,
            li_service_record_inhouse_col.location_additional,
            li_service_record.arr_datetime,
            li_service_record.sr_number,
            li_service_record.handle_staff
           FROM ((((public.li_item
             LEFT JOIN ( SELECT max(li_service_record_inhouse_col_1.code) AS inhouse_col_code,
                    li_service_record_inhouse_col_1.item_key_code
                   FROM public.li_service_record_inhouse_col li_service_record_inhouse_col_1
                  WHERE (li_service_record_inhouse_col_1.item_key_code IS NOT NULL)
                  GROUP BY li_service_record_inhouse_col_1.item_key_code) last_inhouse_col ON ((li_item.key_code = last_inhouse_col.item_key_code)))
             LEFT JOIN public.li_service_record_inhouse_col ON (((last_inhouse_col.item_key_code = li_service_record_inhouse_col.item_key_code) AND (last_inhouse_col.inhouse_col_code = li_service_record_inhouse_col.code))))
             LEFT JOIN public.li_service_record_problem ON ((li_service_record_problem.code = li_service_record_inhouse_col.sr_problem_code)))
             LEFT JOIN public.li_service_record ON ((li_service_record.sr_number = li_service_record_inhouse_col.sr_number)))) collected_item
     LEFT JOIN ( SELECT li_item.key_code,
            li_item.model_code,
            li_item.serial_num,
            li_item.equipment_num,
            li_service_record_onloan_lend.item_key_code AS collected_item_key_code,
            li_service_record.arr_datetime,
            li_service_record.sr_number,
            li_service_record.handle_staff,
            li_service_record.client_code
           FROM (((public.li_item
             LEFT JOIN ( SELECT max(li_service_record_onloan_lend_1.code) AS code,
                    li_service_record_onloan_lend_1.equ_num
                   FROM public.li_service_record_onloan_lend li_service_record_onloan_lend_1
                  WHERE ((li_service_record_onloan_lend_1.equ_num IS NOT NULL) AND (li_service_record_onloan_lend_1.item_key_code IS NOT NULL))
                  GROUP BY li_service_record_onloan_lend_1.equ_num) last_onloan_lend ON ((li_item.equipment_num = last_onloan_lend.equ_num)))
             LEFT JOIN public.li_service_record_onloan_lend ON ((last_onloan_lend.code = li_service_record_onloan_lend.code)))
             LEFT JOIN public.li_service_record ON ((li_service_record.sr_number = li_service_record_onloan_lend.sr_number)))
          WHERE ((li_item.status = 'OL'::bpchar) AND (li_service_record_onloan_lend.item_key_code IS NOT NULL))) onloan_equipment ON ((collected_item.key_code = onloan_equipment.collected_item_key_code)))
     LEFT JOIN public.li_client ON (((li_client.code = onloan_equipment.client_code) OR ((onloan_equipment.client_code IS NULL) AND (li_client.code = collected_item.client_code)))))
     LEFT JOIN public.li_model collected_model ON (((collected_model.code)::text = (collected_item.model_code)::text)))
     LEFT JOIN public.mn_staff collected_staff ON ((collected_staff.code = collected_item.handle_staff)))
     LEFT JOIN public.li_system_position collected_system_position ON (((collected_system_position.code)::text = collected_item."position")))
     LEFT JOIN public.li_location collected_location ON ((collected_location.code = collected_item.location)))
     LEFT JOIN public.li_model onloan_model ON (((onloan_model.code)::text = (onloan_equipment.model_code)::text)))
     LEFT JOIN public.mn_staff onloan_staff ON ((onloan_staff.code = onloan_equipment.handle_staff)))
  WHERE (((onloan_equipment.key_code IS NOT NULL) OR (collected_item.item_status = 'CD'::bpchar) OR (collected_item.item_status = 'IH'::bpchar)) AND (li_client.code IS NOT NULL))
  ORDER BY collected_item.client_code, collected_item.key_code;


--
-- Name: cso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cso (
    client_code character(6),
    model_code character varying(16),
    version character varying(20),
    qty smallint,
    licence_code character(7),
    max_user smallint,
    start_use_date date,
    warranty_start_date date,
    warranty_end_date date,
    delivered_qty smallint,
    extend_by_client_warranty boolean,
    warranty_type character(2),
    maintenance_qty smallint,
    add_code character(8)
);


--
-- Name: edit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.edit_log (
    module character(2),
    datetime timestamp without time zone,
    staff character(7),
    operation character(1),
    table_name character varying(60),
    key_value character varying(60),
    field_name character varying(30),
    old_value character varying(60),
    new_value character varying(60)
);


--
-- Name: edit_rnd_d; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.edit_rnd_d (
    max timestamp without time zone,
    key_value character varying(60)
);


--
-- Name: edit_rnd_s; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.edit_rnd_s (
    datetime timestamp without time zone,
    key_value character varying(60),
    staff bpchar
);


--
-- Name: esli_part_stock_out_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.esli_part_stock_out_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: hasp_list; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hasp_list (
    hasp_id character varying(10) NOT NULL,
    format integer,
    expiry_month integer,
    action integer,
    unlimit integer,
    shop_code character(6),
    module integer,
    verion integer,
    max_user integer NOT NULL
);


--
-- Name: hasp_list_max_user_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hasp_list_max_user_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hasp_list_max_user_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hasp_list_max_user_seq OWNED BY public.hasp_list.max_user;


--
-- Name: hasp_list_sz; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hasp_list_sz (
    hasp_id character varying(10) NOT NULL,
    format integer,
    expiry_month integer,
    action integer,
    unlimit integer,
    shop_code character(6),
    module integer,
    verion integer,
    max_user integer NOT NULL
);


--
-- Name: hasp_list_sz_max_user_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hasp_list_sz_max_user_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hasp_list_sz_max_user_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hasp_list_sz_max_user_seq OWNED BY public.hasp_list_sz.max_user;


--
-- Name: house_status; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.house_status
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999999
    CACHE 1;


--
-- Name: li_in_house_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_record (
    code character(7) NOT NULL,
    status character(2),
    client_code character(6),
    model_code character varying(16),
    serial_num character varying(100),
    supplier_warranty boolean,
    repair_start_date date,
    repair_finish_date date,
    collect_sr_number character(8),
    return_sr_number character(8),
    remarks text,
    part_code character varying(16),
    in_charge character(7),
    need_warranty_approval boolean DEFAULT false NOT NULL,
    seito_warranty_type character(2),
    repair_status character(2),
    quotation_status character(2),
    new_model_code character varying(16),
    new_serial_num character varying(100),
    item_type character(2),
    created_by character(7),
    created_on timestamp without time zone,
    last_status character(2),
    equipment_pick_by character(7),
    equipment_pick_datetime timestamp without time zone,
    new_equipment_num character(6),
    replacement_quotation boolean,
    quotation_num character varying(30),
    return_damage_unit boolean,
    dn_num character varying(30),
    last_roll_back boolean,
    delivery_handover_by character(7),
    delivery_handover_datetime timestamp without time zone,
    repairing_quotation boolean,
    item_status character(2),
    swap_equipment_num character(6),
    item_key_code character(8),
    new_item_key_code character(8),
    quotation_request_by character(7),
    service_record_inhouse_code character(8),
    repair_supplier character varying(10),
    free_repair boolean DEFAULT false,
    free_repair_by character(7),
    re_repairing boolean,
    problem_collect boolean,
    problem_collect_staff character(7),
    problem_collect_reason text,
    client_reply_quotation boolean DEFAULT false,
    refer_inhouse_code character(7),
    sold_equipment boolean DEFAULT false,
    incentive_point double precision,
    incentive_staff character(7),
    closed_date date,
    incentive_date date,
    qc_success boolean,
    qc_staff character(7),
    dispose_handover_by character(7),
    dispose_handover_datetime timestamp without time zone,
    payment_confirmed boolean DEFAULT false,
    wait_payment boolean DEFAULT false,
    adnormal_damage boolean DEFAULT false,
    pi_number character varying(50),
    original_sr_number character(8),
    renew_machine boolean DEFAULT false,
    stock_out_code character(8)
);


--
-- Name: mn_incentive_adjustment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_incentive_adjustment (
    code character(8) NOT NULL,
    adjustment_type character(2),
    action_type character(1),
    adjust_date date,
    staff character(7),
    point double precision,
    ref_num character(8) NOT NULL,
    create_staff character(7),
    create_datetime timestamp without time zone,
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    detail text
);


--
-- Name: mn_outdoor_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_outdoor_record (
    code character(8) NOT NULL,
    type character(2),
    handle_staff character(7),
    arr_datetime timestamp without time zone,
    dept_datetime timestamp without time zone,
    job_site character varying(200),
    job_detail text,
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone,
    job_user character varying(200),
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    ot_hour double precision,
    training_role character(2),
    incentive_point double precision
);


--
-- Name: incentive_score_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.incentive_score_view AS
 SELECT record_type,
    code,
    staff,
    start_datetime,
    end_datetime,
    client_code,
    model_code,
    serial_num,
    part_code,
    train_type,
    adjust_type,
    ref_num,
    remark,
    point,
    problem_point,
    delivery_point,
    pm_point,
    problem_item,
    verify_staff,
    verify_datetime
   FROM ( SELECT 'SR'::text AS record_type,
            sr.sr_number AS code,
            sr.handle_staff AS staff,
            sr.arr_datetime AS start_datetime,
            sr.dept_datetime AS end_datetime,
            sr.client_code,
            srp.model_num AS model_code,
            srp.serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            NULL::text AS remark,
            0 AS point,
                CASE
                    WHEN (srp.count_incentive = true) THEN srp.adjust_incentive_point
                    ELSE (0)::double precision
                END AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            srp.problem_item,
            sr.incentive_verify_by AS verify_staff,
            sr.incentive_verify_datetime AS verify_datetime
           FROM (public.li_service_record sr
             JOIN public.li_service_record_problem srp ON ((sr.sr_number = srp.sr_number)))
          WHERE (("substring"((sr.sr_number)::text, 1, 2) <> 'IH'::text) AND ("substring"((sr.sr_number)::text, 1, 2) <> 'RM'::text) AND ("substring"((sr.sr_number)::text, 1, 2) <> 'PH'::text) AND ("substring"((sr.sr_number)::text, 1, 2) <> 'TR'::text))
        UNION
         SELECT 'SR'::text AS record_type,
            li_service_record.sr_number AS code,
            li_service_record.handle_staff AS staff,
            li_service_record.arr_datetime AS start_datetime,
            li_service_record.dept_datetime AS end_datetime,
            li_service_record.client_code,
            'ZZZZZZZZZ'::text AS model_code,
            ''::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            NULL::text AS remark,
                CASE
                    WHEN (li_service_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.incentive_point
                END AS point,
            (
                CASE
                    WHEN (li_service_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.incentive_point
                END -
                CASE
                    WHEN (li_service_record.problem_incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.problem_incentive_point
                END) AS problem_point,
                CASE
                    WHEN (li_service_record.delivery_incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.delivery_incentive_point
                END AS delivery_point,
                CASE
                    WHEN (li_service_record.pm_incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.pm_incentive_point
                END AS pm_point,
            'ZZZZZZZZZ'::text AS problem_item,
            li_service_record.incentive_verify_by AS verify_staff,
            li_service_record.incentive_verify_datetime AS verify_datetime
           FROM public.li_service_record
          WHERE (("substring"((li_service_record.sr_number)::text, 1, 2) <> 'IH'::text) AND ("substring"((li_service_record.sr_number)::text, 1, 2) <> 'RM'::text) AND ("substring"((li_service_record.sr_number)::text, 1, 2) <> 'PH'::text) AND ("substring"((li_service_record.sr_number)::text, 1, 2) <> 'TR'::text))
        UNION
         SELECT 'IJ'::text AS record_type,
            li_service_record.sr_number AS code,
            li_service_record.handle_staff AS staff,
            li_service_record.arr_datetime AS start_datetime,
            li_service_record.dept_datetime AS end_datetime,
            li_service_record.client_code,
            NULL::text AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            NULL::text AS remark,
                CASE
                    WHEN (li_service_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.incentive_point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            li_service_record.incentive_verify_by AS verify_staff,
            li_service_record.incentive_verify_datetime AS verify_datetime
           FROM public.li_service_record
          WHERE ("substring"((li_service_record.sr_number)::text, 1, 2) = 'IH'::text)
        UNION
         SELECT 'RM'::text AS record_type,
            li_service_record.sr_number AS code,
            li_service_record.handle_staff AS staff,
            li_service_record.arr_datetime AS start_datetime,
            li_service_record.dept_datetime AS end_datetime,
            li_service_record.client_code,
            NULL::text AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            NULL::text AS remark,
                CASE
                    WHEN (li_service_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_service_record.incentive_point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            li_service_record.incentive_verify_by AS verify_staff,
            li_service_record.incentive_verify_datetime AS verify_datetime
           FROM public.li_service_record
          WHERE ("substring"((li_service_record.sr_number)::text, 1, 2) = 'RM'::text)
        UNION
         SELECT 'OJ'::text AS record_type,
            mn_outdoor_record.code,
            mn_outdoor_record.handle_staff AS staff,
            mn_outdoor_record.arr_datetime AS start_datetime,
            mn_outdoor_record.dept_datetime AS end_datetime,
            mn_outdoor_record.job_user AS client_code,
            NULL::text AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            mn_outdoor_record.job_detail AS remark,
                CASE
                    WHEN (mn_outdoor_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE mn_outdoor_record.incentive_point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            mn_outdoor_record.verify_staff,
            mn_outdoor_record.verify_datetime
           FROM public.mn_outdoor_record
          WHERE (mn_outdoor_record.type <> 'TR'::bpchar)
        UNION
         SELECT 'TR'::text AS record_type,
            mn_outdoor_record.code,
            mn_outdoor_record.handle_staff AS staff,
            mn_outdoor_record.arr_datetime AS start_datetime,
            mn_outdoor_record.dept_datetime AS end_datetime,
            mn_outdoor_record.job_user AS client_code,
            NULL::text AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            mn_outdoor_record.training_role AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            mn_outdoor_record.job_detail AS remark,
                CASE
                    WHEN (mn_outdoor_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE mn_outdoor_record.incentive_point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            mn_outdoor_record.verify_staff,
            mn_outdoor_record.verify_datetime
           FROM public.mn_outdoor_record
          WHERE (mn_outdoor_record.type = 'TR'::bpchar)
        UNION
         SELECT 'IH'::text AS record_type,
            li_in_house_record.code,
            li_in_house_record.incentive_staff AS staff,
            li_in_house_record.incentive_date AS start_datetime,
            li_in_house_record.incentive_date AS end_datetime,
            li_in_house_record.client_code,
            li_in_house_record.model_code,
            NULL::text AS serial_num,
            li_in_house_record.part_code,
            NULL::text AS train_type,
            NULL::text AS adjust_type,
            NULL::text AS ref_num,
            NULL::text AS remark,
                CASE
                    WHEN (li_in_house_record.incentive_point IS NULL) THEN (0)::double precision
                    ELSE li_in_house_record.incentive_point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            NULL::bpchar AS verify_staff,
            NULL::timestamp without time zone AS verify_datetime
           FROM public.li_in_house_record
        UNION
         SELECT 'AS'::text AS record_type,
            mn_incentive_adjustment.code,
            mn_incentive_adjustment.staff,
            mn_incentive_adjustment.adjust_date AS start_datetime,
            mn_incentive_adjustment.adjust_date AS end_datetime,
            NULL::bpchar AS client_code,
            NULL::character varying AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            mn_incentive_adjustment.adjustment_type AS adjust_type,
            mn_incentive_adjustment.ref_num,
            mn_incentive_adjustment.detail AS remark,
                CASE
                    WHEN (mn_incentive_adjustment.point IS NULL) THEN (0)::double precision
                    ELSE mn_incentive_adjustment.point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            mn_incentive_adjustment.verify_staff,
            mn_incentive_adjustment.verify_datetime
           FROM public.mn_incentive_adjustment
          WHERE (mn_incentive_adjustment.action_type = 'A'::bpchar)
        UNION
         SELECT 'DS'::text AS record_type,
            mn_incentive_adjustment.code,
            mn_incentive_adjustment.staff,
            mn_incentive_adjustment.adjust_date AS start_datetime,
            mn_incentive_adjustment.adjust_date AS end_datetime,
            NULL::bpchar AS client_code,
            NULL::character varying AS model_code,
            NULL::text AS serial_num,
            NULL::text AS part_code,
            NULL::text AS train_type,
            mn_incentive_adjustment.adjustment_type AS adjust_type,
            mn_incentive_adjustment.ref_num,
            mn_incentive_adjustment.detail AS remark,
                CASE
                    WHEN (mn_incentive_adjustment.point IS NULL) THEN (0)::double precision
                    ELSE mn_incentive_adjustment.point
                END AS point,
            0 AS problem_point,
            0 AS delivery_point,
            0 AS pm_point,
            NULL::text AS problem_item,
            mn_incentive_adjustment.verify_staff,
            mn_incentive_adjustment.verify_datetime
           FROM public.mn_incentive_adjustment
          WHERE (mn_incentive_adjustment.action_type = 'D'::bpchar)) incentive_score_detail;


--
-- Name: li_in_house_quotation_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_quotation_item (
    code character(8) NOT NULL,
    in_house_record_code character(7),
    type character(1),
    hardware_code character varying(16),
    qty integer,
    remarks text
);


--
-- Name: li_in_house_record_action; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_record_action (
    in_house_record_code character(7) NOT NULL,
    code character(8) NOT NULL,
    in_house_action_type character(2),
    start_time timestamp without time zone,
    end_time timestamp without time zone,
    staff_code character(7),
    remarks text,
    suggest_trade_in boolean DEFAULT false NOT NULL,
    trade_in_reason character varying(250),
    quotation_num character varying(30),
    problem_delivery_sr character(8),
    delivery_staff_code character(7),
    roll_back boolean,
    pi_number character varying(50),
    dn_num character varying(50)
);


--
-- Name: inhouse_quotation_tradein_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inhouse_quotation_tradein_view AS
 SELECT code,
    type,
    hardware_code,
    qty,
    piremarks
   FROM ( SELECT li_in_house_quotation_item.in_house_record_code AS code,
                CASE
                    WHEN (li_in_house_quotation_item.type = 'P'::bpchar) THEN 'PA'::text
                    ELSE 'QI'::text
                END AS type,
            li_in_house_quotation_item.hardware_code,
            li_in_house_quotation_item.qty,
            li_in_house_quotation_item.remarks AS piremarks
           FROM public.li_in_house_quotation_item
        UNION
         SELECT li_in_house_record_action.in_house_record_code AS code,
            'TI'::text AS type,
            NULL::character varying AS hardware_code,
            NULL::integer AS qty,
            li_in_house_record_action.trade_in_reason AS piremarks
           FROM public.li_in_house_record_action
          WHERE (li_in_house_record_action.suggest_trade_in IS TRUE)) inhouse_quotation_tradein_detail;


--
-- Name: li_repair_record_part; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_repair_record_part (
    in_house_record_action_code character(8) NOT NULL,
    part_code character varying(16) NOT NULL,
    qty integer,
    new_part boolean,
    second_hand boolean,
    quotation boolean,
    include_parts boolean,
    first_year boolean,
    replace_staff character(7),
    ad_normal_damage boolean DEFAULT false,
    line smallint,
    free_qty integer,
    free_by character(7),
    free_datetime timestamp without time zone,
    free_remark text
);


--
-- Name: li_repair_record_problem; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_repair_record_problem (
    in_house_record_action_code character(8) NOT NULL,
    code character(8) NOT NULL,
    problem_cause_code character(8),
    problem_set character(8),
    problem_set_item character(8),
    remarks text,
    line smallint
);


--
-- Name: inhouse_repair_problem_part_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inhouse_repair_problem_part_view AS
 SELECT in_house_record_action_code,
    problem_cause_code,
    problem_set,
    problem_set_item,
    remarks,
    part_code,
    qty,
    new_part,
    second_hand,
    quotation,
    include_parts,
    first_year,
    replace_staff,
    human_damage
   FROM ( SELECT
                CASE
                    WHEN (ip.in_house_record_action_code IS NULL) THEN ipa.in_house_record_action_code
                    ELSE ip.in_house_record_action_code
                END AS in_house_record_action_code,
            ip.problem_cause_code,
            ip.problem_set,
            ip.problem_set_item,
            ip.remarks,
            ipa.part_code,
            ipa.qty,
            ipa.new_part,
            ipa.second_hand,
            ipa.quotation,
            ipa.include_parts,
            ipa.first_year,
            ipa.replace_staff,
            ipa.ad_normal_damage AS human_damage
           FROM (public.li_repair_record_problem ip
             FULL JOIN public.li_repair_record_part ipa ON (((ipa.in_house_record_action_code = ip.in_house_record_action_code) AND (ipa.line = ip.line))))
          ORDER BY
                CASE
                    WHEN (ip.in_house_record_action_code IS NULL) THEN ipa.in_house_record_action_code
                    ELSE ip.in_house_record_action_code
                END, ip.problem_cause_code) inhouse_repair_problem_part_detail;


--
-- Name: li_reason; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_reason (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    reason_type character(2) DEFAULT 'WO'::bpchar,
    require_remark boolean DEFAULT false
);


--
-- Name: li_service_record_inhouse_ret; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_inhouse_ret (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    model_num character varying(16),
    serial_num character varying(100),
    "position" text,
    inhouse_num character varying(8),
    remark text,
    location character(8),
    line smallint,
    location_additional character varying(10),
    sr_problem_code character(8),
    item_key_code character(8),
    part_code character varying(16)
);


--
-- Name: li_service_record_onloan_ret; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_onloan_ret (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    equ_num character(8),
    model_num character varying(16),
    serial_num character varying(100),
    part_code character varying(16),
    "position" text,
    location character(8),
    line smallint,
    location_additional character varying(10),
    sr_problem_code character(8),
    item_key_code character(8)
);


--
-- Name: li_service_record_part; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_part (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    model_num character varying(16),
    serial_num character varying(100),
    part_code character varying(16),
    qty smallint,
    price double precision,
    human_damage boolean,
    part_return boolean,
    line smallint,
    item_key_code character(8)
);


--
-- Name: sr_inhouse_onloan_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.sr_inhouse_onloan_view AS
 SELECT srtype,
    sr_number,
    code,
    item_key_code,
    model_num,
    serial_num,
    "position",
    inhouse_num,
    premark,
    location,
    location_additional,
    part_code,
    equ_num,
    problem_item,
    problem_cause,
    sr_problem_code,
    collect_reason_desc1,
    collect_reason_desc2,
    problem_solution
   FROM ( SELECT 'IC'::text AS srtype,
            ic.sr_number,
            ic.code,
            ic.item_key_code,
            item.model_code AS model_num,
            item.serial_num,
            ic."position",
            ic.inhouse_num,
            ic.remark AS premark,
            ic.location,
            ic.location_additional,
            ic.part_code,
            NULL::text AS equ_num,
            p.problem_item,
            p.problem_cause,
            ic.sr_problem_code,
            reason.desc1 AS collect_reason_desc1,
            reason.desc2 AS collect_reason_desc2,
            p.remark AS problem_solution
           FROM (((public.li_service_record_inhouse_col ic
             JOIN public.li_item item ON ((ic.item_key_code = item.key_code)))
             LEFT JOIN public.li_service_record_problem p ON (((ic.sr_number = p.sr_number) AND (ic.sr_problem_code = p.code))))
             LEFT JOIN public.li_reason reason ON ((ic.collect_reason_code = reason.code)))
        UNION
         SELECT 'IR'::text AS srtype,
            ir.sr_number,
            ir.code,
            ir.item_key_code,
            item.model_code AS model_num,
            item.serial_num,
            ir."position",
            ir.inhouse_num,
            ir.remark AS premark,
            ir.location,
            ir.location_additional,
            NULL::character varying AS part_code,
            NULL::text AS equ_num,
            p.problem_item,
            p.problem_cause,
            ir.sr_problem_code,
            NULL::character varying AS collect_reason_desc1,
            NULL::character varying AS collect_reason_desc2,
            p.remark AS problem_solution
           FROM ((public.li_service_record_inhouse_ret ir
             JOIN public.li_item item ON ((ir.item_key_code = item.key_code)))
             LEFT JOIN public.li_service_record_problem p ON (((ir.sr_number = p.sr_number) AND (ir.sr_problem_code = p.code))))
        UNION
         SELECT 'OL'::text AS srtype,
            ol.sr_number,
            ol.code,
            ol.item_key_code,
            item.model_code AS model_num,
            item.serial_num,
            ol."position",
            NULL::character varying AS inhouse_num,
            NULL::text AS premark,
            ol.location,
            ol.location_additional,
            ol.part_code,
            ol.equ_num,
            p.problem_item,
            p.problem_cause,
            ol.sr_problem_code,
            NULL::character varying AS collect_reason_desc1,
            NULL::character varying AS collect_reason_desc2,
            p.remark AS problem_solution
           FROM ((public.li_service_record_onloan_lend ol
             JOIN public.li_item item ON ((ol.item_key_code = item.key_code)))
             LEFT JOIN public.li_service_record_problem p ON (((ol.sr_number = p.sr_number) AND (ol.sr_problem_code = p.code))))
        UNION
         SELECT 'OT'::text AS srtype,
            ot.sr_number,
            ot.code,
            ot.item_key_code,
            item.model_code AS model_num,
            item.serial_num,
            ot."position",
            NULL::character varying AS inhouse_num,
            NULL::text AS premark,
            ot.location,
            ot.location_additional,
            ot.part_code,
            ot.equ_num,
            p.problem_item,
            p.problem_cause,
            ot.sr_problem_code,
            NULL::character varying AS collect_reason_desc1,
            NULL::character varying AS collect_reason_desc2,
            p.remark AS problem_solution
           FROM ((public.li_service_record_onloan_ret ot
             JOIN public.li_item item ON ((ot.item_key_code = item.key_code)))
             LEFT JOIN public.li_service_record_problem p ON (((ot.sr_number = p.sr_number) AND (ot.sr_problem_code = p.code))))) sr_inhouse_onloan_detail;


--
-- Name: sr_report_item_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.sr_report_item_view AS
 SELECT srtype,
    sr_number,
    code,
    item_key_code,
    model_num,
    serial_num,
    "position",
    inhouse_num,
    premark,
    location,
    location_additional,
    part_code,
    equ_num,
    problem_item,
    problem_cause,
    sr_problem_code,
    collect_reason_desc1,
    collect_reason_desc2,
    problem_solution
   FROM ( SELECT sr_inhouse_onloan_view.srtype,
            sr_inhouse_onloan_view.sr_number,
            sr_inhouse_onloan_view.code,
            sr_inhouse_onloan_view.item_key_code,
            sr_inhouse_onloan_view.model_num,
            sr_inhouse_onloan_view.serial_num,
            sr_inhouse_onloan_view."position",
            sr_inhouse_onloan_view.inhouse_num,
            sr_inhouse_onloan_view.premark,
            sr_inhouse_onloan_view.location,
            sr_inhouse_onloan_view.location_additional,
            sr_inhouse_onloan_view.part_code,
            sr_inhouse_onloan_view.equ_num,
            sr_inhouse_onloan_view.problem_item,
            sr_inhouse_onloan_view.problem_cause,
            sr_inhouse_onloan_view.sr_problem_code,
            sr_inhouse_onloan_view.collect_reason_desc1,
            sr_inhouse_onloan_view.collect_reason_desc2,
            sr_inhouse_onloan_view.problem_solution
           FROM public.sr_inhouse_onloan_view
        UNION
         SELECT 'PB'::text AS srtype,
            p.sr_number,
            p.code,
            p.item_key_code,
                CASE
                    WHEN (item.model_code IS NULL) THEN p.model_num
                    ELSE item.model_code
                END AS model_num,
            item.serial_num,
            p."position",
            NULL::character varying AS inhouse_num,
            p.remark AS premark,
            p.location,
            p.location_additional,
            NULL::character varying AS part_code,
            item.equipment_num AS equ_num,
            p.problem_item,
            p.problem_cause,
            p.code AS sr_problem_code,
            NULL::character varying AS collect_reason_desc1,
            NULL::character varying AS collect_reason_desc2,
            p.remark AS problem_solution
           FROM (public.li_service_record_problem p
             LEFT JOIN public.li_item item ON ((p.item_key_code = item.key_code)))
          WHERE (NOT (p.code IN ( SELECT sr_inhouse_onloan_view.sr_problem_code
                   FROM public.sr_inhouse_onloan_view
                  WHERE (sr_inhouse_onloan_view.sr_problem_code IS NOT NULL)
                  GROUP BY sr_inhouse_onloan_view.sr_problem_code)))) sr_report_item_detail;


--
-- Name: sr_report_item_with_part_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.sr_report_item_with_part_view AS
 SELECT srtype,
    sr_number,
    code,
    item_key_code,
    model_num,
    serial_num,
    "position",
    inhouse_num,
    premark,
    location,
    location_additional,
    part_code,
    equ_num,
    problem_item,
    problem_cause,
    sr_problem_code,
    collect_reason_desc1,
    collect_reason_desc2,
    problem_solution,
    qty,
    human_damage
   FROM ( SELECT sr_report_item_view.srtype,
            sr_report_item_view.sr_number,
            sr_report_item_view.code,
            sr_report_item_view.item_key_code,
            sr_report_item_view.model_num,
            sr_report_item_view.serial_num,
            sr_report_item_view."position",
            sr_report_item_view.inhouse_num,
            sr_report_item_view.premark,
            sr_report_item_view.location,
            sr_report_item_view.location_additional,
            sr_report_item_view.part_code,
            sr_report_item_view.equ_num,
            sr_report_item_view.problem_item,
            sr_report_item_view.problem_cause,
            sr_report_item_view.sr_problem_code,
            sr_report_item_view.collect_reason_desc1,
            sr_report_item_view.collect_reason_desc2,
            sr_report_item_view.problem_solution,
            NULL::smallint AS qty,
            NULL::boolean AS human_damage
           FROM public.sr_report_item_view
        UNION
         SELECT 'CP'::text AS srtype,
            t.sr_number,
            t.code,
            t.item_key_code,
            item.model_code AS model_num,
            item.serial_num,
            NULL::text AS "position",
            NULL::character varying AS inhouse_num,
            NULL::text AS remark,
            NULL::bpchar AS location,
            NULL::character varying AS location_additional,
            t.part_code,
            NULL::text AS equ_num,
            NULL::bpchar AS problem_item,
            NULL::bpchar AS problem_cause,
            NULL::bpchar AS sr_problem_code,
            NULL::character varying AS collect_reason_desc1,
            NULL::character varying AS collect_reason_desc2,
            NULL::text AS problem_solution,
            t.qty,
            t.human_damage
           FROM (public.li_service_record_part t
             JOIN public.li_item item ON ((t.item_key_code = item.key_code)))) sr_report_item_with_part_detail;


--
-- Name: item_ih_sr_history_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.item_ih_sr_history_view AS
 SELECT item_key_code,
    rcode,
    start_time,
    end_time,
    client,
    staff,
    type,
    onsite,
    problem_item,
    problem_cause,
    solution,
    remark,
    equ_num,
    part_code,
    qty,
    human_damage
   FROM ( SELECT ih.item_key_code,
            ih.code AS rcode,
            ia.start_time,
            ia.end_time,
            ih.client_code AS client,
            ia.staff_code AS staff,
            ia.in_house_action_type AS type,
            false AS onsite,
            pp.problem_set_item AS problem_item,
            pp.problem_cause_code AS problem_cause,
            pp.remarks AS solution,
            ia.remarks AS remark,
            ''::text AS equ_num,
            pp.part_code,
            pp.qty,
            pp.human_damage
           FROM ((public.li_in_house_record ih
             LEFT JOIN ( SELECT ia_1.in_house_record_code,
                    ia_1.code,
                    ia_1.in_house_action_type,
                    ia_1.start_time,
                    ia_1.end_time,
                    ia_1.staff_code,
                    ia_1.remarks,
                    ia_1.suggest_trade_in,
                    ia_1.trade_in_reason,
                    ia_1.quotation_num,
                    ia_1.problem_delivery_sr,
                    ia_1.delivery_staff_code,
                    ia_1.roll_back
                   FROM ( SELECT li_in_house_record_action.in_house_record_code,
                            li_in_house_record_action.code,
                            li_in_house_record_action.in_house_action_type,
                            li_in_house_record_action.start_time,
                            li_in_house_record_action.end_time,
                            li_in_house_record_action.staff_code,
                            li_in_house_record_action.remarks,
                            li_in_house_record_action.suggest_trade_in,
                            li_in_house_record_action.trade_in_reason,
                            li_in_house_record_action.quotation_num,
                            li_in_house_record_action.problem_delivery_sr,
                            li_in_house_record_action.delivery_staff_code,
                            li_in_house_record_action.roll_back
                           FROM public.li_in_house_record_action
                        UNION
                         SELECT li_in_house_record.code AS in_house_record_code,
                            NULL::bpchar AS code,
                            'IHC'::bpchar AS in_house_action_type,
                            li_in_house_record.created_on AS start_time,
                            NULL::timestamp without time zone AS end_time,
                            li_in_house_record.created_by AS staff_code,
                            NULL::text AS remarks,
                            NULL::boolean AS suggest_trade_in,
                            NULL::character varying AS trade_in_reason,
                            NULL::character varying AS quotation_num,
                            NULL::bpchar AS problem_delivery_sr,
                            NULL::bpchar AS delivery_staff_code,
                            NULL::boolean AS roll_back
                           FROM public.li_in_house_record) ia_1) ia ON ((ih.code = ia.in_house_record_code)))
             LEFT JOIN public.inhouse_repair_problem_part_view pp ON ((pp.in_house_record_action_code = ia.code)))
        UNION
         SELECT v.item_key_code,
            sr.sr_number AS rcode,
            sr.arr_datetime AS start_time,
            sr.dept_datetime AS end_time,
            sr.client_code AS client,
            sr.handle_staff AS staff,
            v.srtype AS type,
            true AS onsite,
            v.problem_item,
            v.problem_cause,
            v.premark AS solution,
            sr.remark,
            v.equ_num,
            v.part_code,
            v.qty,
            v.human_damage
           FROM (public.li_service_record sr
             LEFT JOIN public.sr_report_item_with_part_view v ON ((v.sr_number = sr.sr_number)))
          WHERE (v.sr_number IS NOT NULL)) item_ih_sr_history_detail;


--
-- Name: li_lang_text; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_lang_text (
    table_name character varying(60) NOT NULL,
    table_key character varying(60) NOT NULL,
    lang_type character varying(20) NOT NULL,
    default_lang boolean,
    data text
);


--
-- Name: lang_text_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.lang_text_view AS
 SELECT table_name,
    table_key,
    max(
        CASE
            WHEN ((lang_type)::text = 'ENG'::text) THEN data
            ELSE ''::text
        END) AS eng,
    max(
        CASE
            WHEN ((lang_type)::text = 'TCHIN'::text) THEN data
            ELSE ''::text
        END) AS tchin,
    max(
        CASE
            WHEN ((lang_type)::text = 'SCHIN'::text) THEN data
            ELSE ''::text
        END) AS schin,
    max(
        CASE
            WHEN ((lang_type)::text = 'THAI'::text) THEN data
            ELSE ''::text
        END) AS thai,
    max(
        CASE
            WHEN ((lang_type)::text = 'JAPAN'::text) THEN data
            ELSE ''::text
        END) AS japan,
    max(
        CASE
            WHEN ((lang_type)::text = 'HOLLAND'::text) THEN data
            ELSE ''::text
        END) AS holland,
    max(
        CASE
            WHEN ((lang_type)::text = 'VIETNAM'::text) THEN data
            ELSE ''::text
        END) AS vietnam,
    max(
        CASE
            WHEN ((lang_type)::text = 'INDONESIAN'::text) THEN data
            ELSE ''::text
        END) AS indonesian,
    max(
        CASE
            WHEN default_lang THEN data
            ELSE ''::text
        END) AS default_lang
   FROM public.li_lang_text
  GROUP BY table_name, table_key;


--
-- Name: mn_leave_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_leave_record (
    code character(8) NOT NULL,
    type character(2),
    action_type character(2),
    staff character(7),
    start_date date,
    end_date date,
    qty double precision,
    ad_hoc boolean,
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone,
    mark_delete boolean,
    halfday_al_count smallint,
    halfday_ot_count smallint,
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    reason text,
    fiscal_year character(4)
);


--
-- Name: leave_record_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.leave_record_view AS
 SELECT mn_leave_record.code,
    mn_leave_record.type,
    mn_leave_record.action_type,
    mn_leave_record.staff,
    mn_leave_record.start_date,
    mn_leave_record.end_date,
    mn_leave_record.qty,
    mn_leave_record.ad_hoc,
    mn_leave_record.remark,
    mn_leave_record.create_staff,
    mn_leave_record.create_datetime,
    mn_leave_record.mark_delete,
    mn_leave_record.halfday_al_count,
    mn_leave_record.halfday_ot_count,
    mn_leave_record.verify_staff,
    mn_leave_record.verify_datetime,
    mn_leave_record.reason,
    handlestaff.dept AS department_code
   FROM (public.mn_leave_record
     JOIN public.mn_staff handlestaff ON ((mn_leave_record.staff = handlestaff.code)))
  WHERE (mn_leave_record.mark_delete = false);


--
-- Name: li_accessory_stock_in; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_accessory_stock_in (
    code character(8) NOT NULL,
    supplier_code character varying(10),
    dn_num character varying(20),
    delivery_date date,
    file_name character(200),
    po_num character varying(20),
    reference_num character varying(30),
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_accessory_stock_in_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_accessory_stock_in_item (
    accessory_stock_in_code character(8) NOT NULL,
    model_code character varying(16) NOT NULL,
    qty integer,
    warranty_expiry date,
    serial_num character varying(100),
    line smallint NOT NULL
);


--
-- Name: li_accessories_serial_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.li_accessories_serial_view AS
 SELECT li_accessory_stock_in.code,
    li_accessory_stock_in.supplier_code,
    li_accessory_stock_in.dn_num,
    li_accessory_stock_in.delivery_date,
    li_accessory_stock_in.reference_num,
    li_accessory_stock_in.po_num,
    li_accessory_stock_in_item.line,
    li_accessory_stock_in_item.model_code,
    li_accessory_stock_in_item.serial_num,
    li_accessory_stock_in_item.warranty_expiry
   FROM (public.li_accessory_stock_in
     JOIN public.li_accessory_stock_in_item ON ((li_accessory_stock_in.code = li_accessory_stock_in_item.accessory_stock_in_code)))
  WHERE (li_accessory_stock_in_item.serial_num IS NOT NULL);


--
-- Name: li_accessories_stock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_accessories_stock (
    item_type character(2) NOT NULL,
    model_code character varying(16) NOT NULL,
    qty integer
);


--
-- Name: li_accessory_stock_in_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_accessory_stock_in_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_brand; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_brand (
    code character varying(10) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    suppliers character varying(200),
    remarks text
);


--
-- Name: li_brand_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_brand_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_broadband_company; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_broadband_company (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_bussiness_partner; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_bussiness_partner (
    code character varying(10) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    addr1 character varying(60),
    addr2 character varying(60),
    addr3 character varying(60),
    tel character varying(50),
    fax character varying(50),
    contact1 character varying(200),
    contact2 character varying(200),
    contact1tel character varying(50),
    contact2tel character varying(50),
    remarks text,
    country_code character(3)
);


--
-- Name: li_bussiness_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_bussiness_type (
    code character(2) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_client_accessories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_accessories (
    client_code character(6) NOT NULL,
    model_code character varying(16) NOT NULL,
    qty integer,
    delivered_qty integer,
    provided_by character(2) NOT NULL,
    stock_out_type character(2) DEFAULT 'SA'::bpchar NOT NULL
);


--
-- Name: li_client_auto_email; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_auto_email (
    client_code character(6) NOT NULL,
    email character varying(60) NOT NULL
);


--
-- Name: li_client_auto_email_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_auto_email_log (
    code character(8) NOT NULL,
    email_datetime timestamp without time zone,
    client_code character(6),
    to_address text,
    subject text,
    content text,
    from_address text,
    attachment text,
    email_success boolean,
    email_log text,
    last_update_datetime timestamp without time zone
);


--
-- Name: li_client_auto_email_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_auto_email_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_auto_report; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_auto_report (
    client_code character(6) NOT NULL,
    report_id character(5) NOT NULL,
    type character(2) NOT NULL,
    day_of_month smallint,
    lang_type character varying(20),
    file_type character varying(20)
);


--
-- Name: li_client_chain; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_chain (
    client_code character(6) NOT NULL,
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_client_chain_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_chain_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_contact (
    client_code character(6) NOT NULL,
    sequence smallint NOT NULL,
    name character varying(60) NOT NULL,
    tel character varying(20),
    fax character varying(20),
    mobile character varying(20),
    email character varying(60),
    "position" character varying(200)
);


--
-- Name: li_client_dn; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_dn (
    dn_code character(8) NOT NULL,
    create_date timestamp without time zone,
    client_code character(6),
    bill_name character varying(250),
    addr1 character varying(60),
    addr2 character varying(60),
    addr3 character varying(60),
    fax character varying(20),
    tel character varying(30),
    attention character varying(255),
    terms character varying(255),
    due_date date,
    reference character varying(30),
    representative character varying(100),
    delivered_comfirm_by character(7),
    delivered_comfirm_date timestamp without time zone,
    printed_by character(7),
    printed_on timestamp without time zone,
    last_reprinted_by character(7),
    last_reprinted_on timestamp without time zone,
    last_modified_by character(7),
    last_modified_on timestamp without time zone,
    reprint_count integer,
    remarks text,
    use_date date,
    print_tradein boolean DEFAULT false,
    created_by character(7),
    delivery_by character(7),
    client_dn_type character(2) DEFAULT 'SA'::bpchar NOT NULL,
    chop_confirmed_by character(7),
    chop_confirmed_date timestamp without time zone,
    multi_shop boolean DEFAULT false
);


--
-- Name: li_client_dn_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_dn_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999
    CACHE 1
    CYCLE;


--
-- Name: li_client_dn_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_dn_item (
    dn_code character(8) NOT NULL,
    line integer NOT NULL,
    model_code character varying(16),
    serial_num character varying(200),
    qty integer,
    remarks text,
    provided_by character(2),
    item_key_code character(8),
    version character varying(20),
    licence_code character varying(7),
    add_date date,
    software_add_code character(8)
);


--
-- Name: li_client_dn_ms_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_dn_ms_item (
    dn_code character(8) NOT NULL,
    line integer NOT NULL,
    shop_code character(6),
    model_code character varying(16),
    qty integer,
    remarks text,
    provided_by character(2),
    version character varying(20),
    licence_code character(7),
    software_add_code character(8)
);


--
-- Name: li_client_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_file (
    client_code character(6) NOT NULL,
    file_index smallint NOT NULL,
    file_desc character varying(200),
    file_date timestamp without time zone,
    file_by character(7),
    file_level_group character(1),
    file_level smallint,
    file_name character varying(200)
);


--
-- Name: li_client_hardware; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_hardware (
    client_code character(6) NOT NULL,
    item_key_code character(8) NOT NULL,
    delivery_date date,
    start_use_date date,
    location character varying(8),
    quotation character varying(20),
    dn_num character varying(20),
    warranty_start date,
    warranty_end date,
    warranty_type character(2),
    provided_by character(2),
    remark text,
    extend_by_client_warranty boolean DEFAULT false,
    verify boolean,
    location_additional character varying(100),
    quotation_item_code character varying(8),
    current_warranty_start date,
    current_warranty_end date,
    current_warranty_type character(2) DEFAULT 'NO'::bpchar
);


--
-- Name: li_client_hw_warranty_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_hw_warranty_hist (
    code character(8) NOT NULL,
    client_code character(6),
    item_key_code character(8),
    created_by character(7),
    created_on timestamp without time zone,
    warranty_start date,
    warranty_end date,
    warranty_type character(2),
    remark text,
    modified_by character(7),
    modified_on timestamp without time zone
);


--
-- Name: li_client_hw_warranty_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_hw_warranty_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1;


--
-- Name: li_client_ms_dn_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_ms_dn_item (
    dn_code character(8) NOT NULL,
    line integer NOT NULL,
    shop_code character(6),
    model_code character varying(16),
    qty integer,
    remarks text,
    provided_by character(2),
    item_key_code character(8),
    version character varying(20),
    licence_code character(7),
    software_add_code character(8)
);


--
-- Name: li_client_octopus_device; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_octopus_device (
    device_id character varying(10) NOT NULL,
    client_code character(6),
    outlet character varying(5),
    station character varying(3),
    firmware_version character varying(20),
    full_blist_version character varying(20),
    interim_blist_version character varying(20),
    status character(1),
    update_datetime timestamp without time zone
);


--
-- Name: li_client_octopus_dialup_statu; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_octopus_dialup_statu (
    code character(8) NOT NULL,
    client_code character(6),
    datetime timestamp without time zone,
    aborted_by_user boolean,
    dialup_success boolean,
    dialup_count smallint,
    upload_success boolean,
    upload_dir_file_count smallint,
    ftp_upload_count smallint,
    download_success boolean,
    ftp_download_count smallint,
    download_dir_file_count smallint,
    setting text,
    log text,
    upload_datetime timestamp without time zone
);


--
-- Name: li_client_octopus_err; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_octopus_err (
    code character(8) NOT NULL,
    client_code character(6),
    datetime timestamp without time zone,
    device_id character varying(10),
    outlet character varying(5),
    station character varying(3),
    type character(4),
    db_value character varying(20),
    upload_value character varying(20),
    remark text
);


--
-- Name: li_client_octopus_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_octopus_log (
    code character(8) NOT NULL,
    client_code character(6),
    datetime timestamp without time zone,
    device_id character varying(10),
    outlet character varying(5),
    station character varying(3),
    file_name character varying(30),
    file_size bigint,
    file_datetime timestamp without time zone,
    upload_success boolean,
    upload_datetime timestamp without time zone,
    file_not_found boolean,
    firmware_version character varying(20),
    full_blist_version character varying(20),
    interim_blist_version character varying(20),
    remark text
);


--
-- Name: li_client_octopus_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_octopus_version (
    client_code character(6) NOT NULL,
    date date NOT NULL,
    firmware_version character varying(20),
    full_blist_version character varying(20),
    interim_blist_version character varying(20),
    upload_datetime timestamp without time zone
);


--
-- Name: li_client_register; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_register (
    client_code character(6) NOT NULL,
    license_id character varying(50) NOT NULL,
    hardware_id character varying(20),
    created_datetime timestamp without time zone,
    last_modifited_datetime timestamp without time zone,
    registered_datetime timestamp without time zone,
    license_content text,
    allow_temp_license boolean DEFAULT false,
    suspend boolean DEFAULT false
);


--
-- Name: li_client_register_hardware; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_register_hardware (
    hardware_id character varying(20) NOT NULL,
    suspend boolean DEFAULT false
);


--
-- Name: li_client_register_loan; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_register_loan (
    license_id character varying(50) NOT NULL,
    client_code character(6),
    hardware_id character varying(20),
    created_datetime timestamp without time zone,
    last_modifited_datetime timestamp without time zone,
    registered_datetime timestamp without time zone,
    license_content text,
    allow_temp_license boolean DEFAULT false,
    suspend boolean DEFAULT false,
    hardware_desc character varying(250),
    loan_type character(5)
);


--
-- Name: li_client_register_loan_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_register_loan_type (
    code character(5) NOT NULL,
    type_desc character varying(50),
    offline_action boolean DEFAULT false
);


--
-- Name: li_client_register_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_register_log (
    client_code character(6),
    license_id character varying(50),
    hardware_id character varying(20),
    created_datetime timestamp without time zone,
    username character varying(250),
    action character(4),
    alert boolean DEFAULT false,
    extra_info text
);


--
-- Name: li_client_remote_ip; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_remote_ip (
    client_code character(6) NOT NULL,
    ip character varying(30),
    update_datetime timestamp without time zone,
    remote_type character(1),
    cfg_name character varying(60),
    remark text,
    cfg_file bytea
);


--
-- Name: li_client_sms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_sms (
    client_code character(6) NOT NULL,
    mobile character varying(20) NOT NULL,
    name1 character varying(60),
    name2 character varying(60)
);


--
-- Name: li_client_software; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_software (
    client_code character(6) NOT NULL,
    model_code character varying(16) NOT NULL,
    version character varying(20) NOT NULL,
    qty smallint,
    licence_code character(7) NOT NULL,
    max_user smallint,
    start_use_date date,
    warranty_start_date date,
    warranty_end_date date,
    delivered_qty smallint,
    extend_by_client_warranty boolean DEFAULT false,
    warranty_type character(2) DEFAULT 'LO'::bpchar,
    maintenance_qty smallint,
    add_code character(8) NOT NULL,
    verify boolean,
    remark text,
    end_use_date date,
    grace_periods smallint DEFAULT 0
);


--
-- Name: li_client_software_add_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_software_add_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_stock_transfer; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_stock_transfer (
    key_code character(8) NOT NULL,
    from_client_code character(6),
    to_client_code character(6),
    approved_by character(7),
    approved_on timestamp without time zone,
    remarks text,
    transfer_type character(2),
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_client_stock_transfer_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_stock_transfer_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999
    CACHE 1
    CYCLE;


--
-- Name: li_client_stock_transfer_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_stock_transfer_item (
    key_code character(8) NOT NULL,
    item_key_code character(8) NOT NULL,
    equipment_num character(6)
);


--
-- Name: li_client_stop_service_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_stop_service_hist (
    code character(8) NOT NULL,
    client_code character(6),
    stop_service_start timestamp without time zone,
    stop_service_end timestamp without time zone,
    stop_service_start_by character(7),
    stop_service_end_by character(7),
    stop_service_start_remark text,
    stop_service_end_remark text
);


--
-- Name: li_client_stop_service_history_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_stop_service_history_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_sw_warranty_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_sw_warranty_hist (
    code character(8) NOT NULL,
    client_code character(6),
    model_code character varying(16),
    version character varying(20),
    licence_code character(7),
    created_by character(7),
    created_on timestamp without time zone,
    warranty_start date,
    warranty_end date,
    warranty_type character(2),
    remark text,
    maintenance_qty smallint,
    add_date date,
    software_add_code character(8)
);


--
-- Name: li_client_sw_warranty_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_sw_warranty_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_warranty_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_warranty_history (
    code character(8) NOT NULL,
    client_code character(6) NOT NULL,
    warranty_start_date date,
    warranty_end_date date,
    warranty_type character(2),
    warranty_grace_period_code character(1) DEFAULT 'A'::bpchar NOT NULL,
    job_count_service boolean DEFAULT false,
    normal_service_start time without time zone,
    normal_service_end time without time zone,
    holiday_service_start time without time zone,
    holiday_service_end time without time zone,
    warranty_num character varying(50),
    warranty_handled_by character varying(200),
    created_by character(7),
    created_on timestamp without time zone,
    modified_by character(7),
    modified_on timestamp without time zone,
    remark text,
    old_warranty_end_date date,
    warranty_invoice_no character varying(50)
);


--
-- Name: li_client_warranty_history_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_warranty_history_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_warranty_hour; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_warranty_hour (
    code character(8) NOT NULL,
    client_code character(6),
    invoice_num character varying(20),
    add_hour integer,
    created_by character(7),
    created_on timestamp without time zone,
    remarks text,
    add_type character(2) DEFAULT 'HR'::bpchar
);


--
-- Name: li_client_warranty_hour_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_warranty_hour_hist (
    code character(8) NOT NULL,
    client_code character(7),
    invoice_num character varying(20),
    table_name character varying(50),
    table_key character varying(20),
    created_by character(7),
    created_on timestamp without time zone,
    previous_balance integer,
    add_hour integer,
    balance integer,
    history_type character(2) DEFAULT 'HR'::bpchar
);


--
-- Name: li_client_warranty_hour_history_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_warranty_hour_history_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_warranty_hour_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_client_warranty_hour_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_client_web_login; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_web_login (
    client_code character(6) NOT NULL,
    username character varying(20) NOT NULL,
    password text,
    name1 character varying(60),
    name2 character varying(60),
    email character varying(60),
    depart character varying(200),
    "position" character varying(200),
    status character(1),
    force_change_password boolean
);


--
-- Name: li_client_web_oper_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_client_web_oper_log (
    datetime timestamp without time zone,
    client_code character(6),
    username character varying(20),
    log_type character(2),
    remark1 character varying(100),
    remark2 text
);


--
-- Name: li_equi_type_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equi_type_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_c; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_c
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_d; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_d
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_k; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_k
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_l; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_l
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_m; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_m
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_p; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_p
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_s; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_s
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_t; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_t
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_num_seq_u; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_num_seq_u
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_transfer; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_equipment_transfer (
    equipment_transfer_code character(8) NOT NULL,
    client_code character(6),
    created_by character(7),
    created_on timestamp without time zone,
    approved_by character(7),
    approved_on timestamp without time zone,
    remarks text
);


--
-- Name: li_equipment_transfer_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_equipment_transfer_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_equipment_transfer_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_equipment_transfer_item (
    equipment_transfer_code character(8) NOT NULL,
    item_key_code character(8) NOT NULL,
    warranty_start_date date,
    warranty_end_date date,
    warranty_type character(2),
    equipment_num character(6)
);


--
-- Name: li_equipment_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_equipment_type (
    code character varying(16) NOT NULL,
    type character(2),
    desc1 character varying(200),
    desc2 character varying(200),
    remarks text,
    initial_char character(1),
    loan_license_avaiable boolean
);


--
-- Name: li_equipment_type_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_equipment_type_item (
    equipment_type_code character varying(16) NOT NULL,
    problem_group_code character(8) NOT NULL
);


--
-- Name: li_equipment_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.li_equipment_view AS
 SELECT li_item.equipment_num,
    li_model.desc1,
    li_model.desc2
   FROM (public.li_item
     JOIN public.li_model ON ((((li_item.model_code)::text = (li_model.code)::text) AND (li_item.equipment_num IS NOT NULL))));


--
-- Name: li_generate_number; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_generate_number (
    generate_number character varying(20) NOT NULL,
    generate_type character(3) NOT NULL,
    client_code character(6),
    created_by character(7),
    created_datetime timestamp without time zone,
    remark text,
    mark_void boolean DEFAULT false
);


--
-- Name: li_grace_period; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_grace_period (
    code character(1) NOT NULL,
    desc1 character varying(200) NOT NULL,
    desc2 character varying(200) NOT NULL,
    grace_day integer
);


--
-- Name: li_hasp_key; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_hasp_key (
    hasp_type character(5) NOT NULL,
    desc1 character varying(200),
    password text,
    sequence smallint,
    key smallint
);


--
-- Name: li_holiday; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_holiday (
    holiday date NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    keymap character(8),
    bill_disc smallint,
    general character(2)
);


--
-- Name: li_in_house_quotation_item_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_in_house_quotation_item_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_in_house_record_action_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_in_house_record_action_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_in_house_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_in_house_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_in_house_record_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_record_file (
    in_house_record_code character(7) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_in_house_record_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_in_house_record_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_in_house_record_in_out; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_record_in_out (
    in_house_record_code character(7) NOT NULL,
    code integer NOT NULL,
    in_out_time timestamp without time zone,
    in_house boolean NOT NULL,
    staff_code character(7),
    remarks text
);


--
-- Name: li_in_house_record_lock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_record_lock (
    code character(7) NOT NULL,
    datetime timestamp without time zone
);


--
-- Name: li_in_house_status_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_status_history (
    code character(36) NOT NULL,
    history_date timestamp without time zone,
    inhouse_code character(7),
    status_type character(2),
    status character(2),
    staff_code character(7)
);


--
-- Name: li_in_house_wait_part; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_in_house_wait_part (
    in_house_record_code character(7),
    code character(8) NOT NULL,
    part_code character varying(16),
    qty integer,
    remarks text,
    confirm_qty integer
);


--
-- Name: li_in_house_wait_part_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_in_house_wait_part_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_inhouse_quot_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_inhouse_quot_status (
    code character(2) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_inhouse_repair_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_inhouse_repair_status (
    code character(2) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_inhouse_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_inhouse_status (
    code character(2) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_io_import; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_io_import (
    code character(8) NOT NULL,
    data_type character(2),
    io_date date,
    filename character varying(40),
    last_modify_datetime timestamp without time zone
);


--
-- Name: li_io_import_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_io_import_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_item_client_seito_serial_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_item_client_seito_serial_seq
    START WITH 2200001
    INCREMENT BY 1
    MINVALUE 2200001
    MAXVALUE 2299999
    CACHE 1
    CYCLE;


--
-- Name: li_item_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_item_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999999
    CACHE 1
    CYCLE;


--
-- Name: li_item_other_serial; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item_other_serial (
    item_key_code character(8) NOT NULL,
    serial_num character varying(100) NOT NULL
);


--
-- Name: li_item_rfid_tag; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item_rfid_tag (
    item_key_code character(8) NOT NULL,
    tag_code character varying(20) NOT NULL,
    tag_serial character varying(20)
);


--
-- Name: li_item_source; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item_source (
    key_code character(8) NOT NULL,
    item_source_type character(2),
    client_code character(6),
    desc1 character varying(255),
    create_staff character(7),
    create_date timestamp without time zone,
    remarks text,
    account_approved_by character(7),
    account_approved_on timestamp without time zone,
    warranty_approved_by character(7),
    warranty_approved_on timestamp without time zone
);


--
-- Name: li_item_source_code_seq_cl; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_item_source_code_seq_cl
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_item_source_code_seq_se; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_item_source_code_seq_se
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_item_source_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item_source_item (
    key_code character(8) NOT NULL,
    model_code character varying(16) NOT NULL,
    serial_num character varying(100),
    warranty_end_date date,
    include_parts boolean,
    item_key_code character(8),
    line smallint NOT NULL,
    supplier_code character varying(10),
    supplier_warranty_start date,
    supplier_warranty_end date,
    qty smallint
);


--
-- Name: li_item_status_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_item_status_history (
    code character(8) NOT NULL,
    item_key_code character(8),
    item_type character(2),
    item_status character(2),
    client_code character(6),
    document_type character(2),
    document_code character varying(10),
    staff_code character(7),
    history_date timestamp without time zone
);


--
-- Name: li_item_status_history_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_item_status_history_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_item_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.li_item_view AS
 SELECT li_item.key_code,
    li_item.serial_num AS master_serial_num,
    li_item.serial_num,
    li_item.model_code,
    li_item.date_in_office,
    li_item.date_out_stock,
    li_item.out_stock_by,
    li_item.end_date,
    li_item.status,
    li_item.remarks,
    li_item.supplier_dn,
    li_item.supplier_dn_key_code,
    li_item.provided_by,
    li_item.write_off_code,
    li_item.waiting_approval,
    li_item.item_type,
    li_item.supplier_warranty_start,
    li_item.supplier_warranty_end,
    li_item.demo_unit,
    li_item.fixed_asset_num,
    li_item.office_location,
    li_item.equipment_num,
    li_item.client_code,
    li_item.document_type,
    li_item.document_num,
    li_item.last_status
   FROM public.li_item
UNION
 SELECT li_item.key_code,
    li_item.serial_num AS master_serial_num,
    li_item_other_serial.serial_num,
    li_item.model_code,
    li_item.date_in_office,
    li_item.date_out_stock,
    li_item.out_stock_by,
    li_item.end_date,
    li_item.status,
    li_item.remarks,
    li_item.supplier_dn,
    li_item.supplier_dn_key_code,
    li_item.provided_by,
    li_item.write_off_code,
    li_item.waiting_approval,
    li_item.item_type,
    li_item.supplier_warranty_start,
    li_item.supplier_warranty_end,
    li_item.demo_unit,
    li_item.fixed_asset_num,
    li_item.office_location,
    li_item.equipment_num,
    li_item.client_code,
    li_item.document_type,
    li_item.document_num,
    li_item.last_status
   FROM (public.li_item
     JOIN public.li_item_other_serial ON ((li_item.key_code = li_item_other_serial.item_key_code)));


--
-- Name: li_job_list; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_job_list (
    job_id character(8) NOT NULL,
    job_type character(2),
    job_title character varying(200),
    status character(1),
    created_staff character(7),
    create_date timestamp without time zone,
    modified_staff character(7),
    modified_date timestamp without time zone,
    requested_by character(7),
    approved_by character(7),
    comfirmed_by character(7),
    handle_staff1 character(7),
    target_date date,
    client_name character varying(200),
    job_desc text,
    remarks text,
    handle_staff2 character(7)
);


--
-- Name: li_job_list_attachment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_job_list_attachment (
    job_id character(8) NOT NULL,
    file_index smallint NOT NULL,
    file_desc character varying(250),
    file_date date,
    file_by character(7),
    file_name character varying(200)
);


--
-- Name: li_job_list_id_seq_rd; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_job_list_id_seq_rd
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_job_order; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_job_order (
    job_number character(10) NOT NULL,
    create_staff character(7),
    create_time timestamp without time zone,
    last_modify_by character(7),
    job_type character(2),
    client_code character(6),
    contact character varying(200),
    tel character varying(20),
    problem text,
    action_type character(2),
    act_staff character(7),
    arr_est_time timestamp without time zone,
    status character(1),
    urgent boolean,
    call_time timestamp without time zone,
    not_charge boolean,
    follow_job_number character(10),
    closed_by character(7),
    closed_on timestamp without time zone,
    job_level1 double precision,
    job_level2 double precision,
    job_level3 double precision,
    job_level4 double precision,
    job_level5 double precision,
    not_charge_staff character(7),
    cancel_void_reason text,
    job_priority smallint,
    client_order_no character varying(50)
);


--
-- Name: li_job_order_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_job_order_file (
    job_order_code character(10) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_job_order_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_job_order_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_job_order_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_job_order_item (
    job_number character(10) NOT NULL,
    sr_number character(8) NOT NULL
);


--
-- Name: li_job_order_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.li_job_order_view AS
 SELECT job_number,
    create_staff,
    create_time,
    last_modify_by,
    job_type,
    client_code,
    contact,
    tel,
    problem,
    action_type,
    act_staff,
    arr_est_time,
    status,
    urgent,
    call_time,
    not_charge,
    follow_job_number,
    closed_by,
    closed_on,
    job_level1,
    job_level2,
    job_level3,
    job_level4,
    job_level5,
    not_charge_staff,
    cancel_void_reason,
    job_priority,
    client_order_no
   FROM public.li_job_order
  WHERE (call_time >= '2018-01-01 00:00:00'::timestamp without time zone);


--
-- Name: li_location_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_location_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_ma_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_ma_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999
    CACHE 1
    CYCLE;


--
-- Name: li_ma_quotation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation (
    quotation_code character varying(16) NOT NULL,
    active boolean,
    printed boolean,
    status character(1),
    ma_code character varying(7),
    ma_start_date date,
    ma_end_date date,
    validity_date date,
    client_code character(6),
    pi_number character varying(50),
    representative character varying(100),
    representative_title character varying(100),
    created_by character(7),
    created_on timestamp without time zone,
    confirmed_by character(7),
    confirmed_on timestamp without time zone,
    signed_by character(7),
    signed_on timestamp without time zone,
    rejected_by character(7),
    rejected_on timestamp without time zone,
    lang_type character varying(20),
    date_format character varying(50),
    remark text,
    client_address character varying(255),
    contract_number character varying(255),
    voided_by character(7),
    voided_on date
);


--
-- Name: li_ma_quotation_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_ma_quotation_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 9999
    CACHE 1
    CYCLE;


--
-- Name: li_ma_quotation_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_contact (
    quotation_code character varying(16) NOT NULL,
    sequence smallint NOT NULL,
    contact_type character(1),
    name character varying(60),
    tel character varying(20),
    fax character varying(20),
    mobile character varying(20),
    email character varying(60)
);


--
-- Name: li_ma_quotation_discount; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_discount (
    quotation_code character varying(16) NOT NULL,
    sequence smallint NOT NULL,
    discount_desc character varying(200),
    discount_price double precision,
    quotation_selection_group_code character(8)
);


--
-- Name: li_ma_quotation_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_file (
    quotation_code character varying(16) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_ma_quotation_group; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_group (
    quotation_code character varying(16) NOT NULL,
    sequence smallint NOT NULL,
    quotation_group_code character(8),
    quotation_group_item_code character(8),
    quotation_selection_group_code character(8),
    open_desc text
);


--
-- Name: li_ma_quotation_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_item (
    quotation_code character varying(16) NOT NULL,
    sequence smallint NOT NULL,
    quotation_group_item_code character(8),
    item_type character(1),
    item_key_code character(8),
    model_code character varying(16),
    item_desc character varying(200),
    warranty_type character(2),
    qty smallint,
    unit_price double precision,
    discounted_unit_price double precision,
    remark text,
    last_warranty_end_date date,
    original_unit_price double precision DEFAULT 0,
    quotation_group_item_sequence integer,
    version character varying(20),
    licence_code character varying(7),
    model_ma_code character(8),
    software_qty smallint,
    add_date date,
    software_add_code character(8),
    prorated boolean,
    under_delivery boolean
);


--
-- Name: li_ma_quotation_open_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_open_item (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    unit_price double precision,
    discounted_unit_price double precision,
    active boolean DEFAULT false,
    remark text
);


--
-- Name: li_ma_quotation_open_item_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_ma_quotation_open_item_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_ma_quotation_payment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_payment (
    quotation_code character varying(16) NOT NULL,
    sequence smallint NOT NULL,
    percentage double precision,
    period double precision,
    pay_amount double precision DEFAULT 0,
    quotation_selection_group_code character(8)
);


--
-- Name: li_ma_quotation_seito_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_ma_quotation_seito_contact (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    tel character varying(20),
    fax character varying(20),
    mobile character varying(20),
    email character varying(60),
    active boolean DEFAULT false,
    priority smallint DEFAULT 0
);


--
-- Name: li_ma_quotation_seito_contact_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_ma_quotation_seito_contact_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_manual_io; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_manual_io (
    code character(8) NOT NULL,
    io_code character(8),
    io_date date,
    io_type character(1),
    io_datetime timestamp without time zone,
    staff character(7),
    create_staff character(7),
    create_datetime timestamp without time zone,
    remark text
);


--
-- Name: li_manual_io_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_manual_io_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_model_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_model_file (
    model_code character varying(16) NOT NULL,
    file_index smallint NOT NULL,
    file_desc character varying(200),
    file_date timestamp without time zone,
    file_by character(7),
    file_name character varying(200)
);


--
-- Name: li_model_ma; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_model_ma (
    model_code character varying(16) NOT NULL,
    model_ma_code character(8) NOT NULL,
    version character varying(20),
    user_from smallint,
    user_to smallint,
    ma_price double precision,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_model_ma_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_model_ma_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_model_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.li_model_view AS
 SELECT li_model.code,
    li_model.desc1,
    li_model.desc2,
    li_model.brand_code,
    li_model.equipment_type_code,
    li_model.version,
    li_model.stock,
    li_model.start_date,
    li_model.discontinue_date,
    li_model.min_stock,
    li_model.max_stock,
    li_model.active_level,
    li_model.remarks,
    li_model.warranty_month,
    li_model.large_file_name,
    li_model.small_file_name,
    li_model.standard_selling_price,
    li_model.max_discount,
    li_model.warranty_start_equal_start_use,
    li_model.need_rfid,
    li_model.reserve_stock,
    li_model.onloan_stock,
    li_model.require_serial,
    li_model.inhouse_stock,
    li_model.demo_unit,
    li_model.power_consumption,
    li_model.dimension_height,
    li_model.dimension_width,
    li_model.dimension_depth,
    li_model.power_count,
    li_model.utp_count,
    li_model.project_remarks,
    li_model.damage_rank,
    li_model.verify_by,
    li_model.verify_on,
    li_model.required_height,
    li_model.required_width,
    li_model.required_depth,
    li_model.not_use_in_new_ref,
    li_model.delivery_points,
    li_model.pm_points,
    li_model.inhouse_points,
    li_model.seito_module,
    li_model.ma_labour_only,
    li_model.ma_labour_part,
    li_model.ma_gift,
    li_model.ma_remark,
    li_equipment_type.type
   FROM (public.li_model
     JOIN public.li_equipment_type ON (((li_model.equipment_type_code)::text = (li_equipment_type.code)::text)));


--
-- Name: li_notice_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_notice_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_onloan_transfer; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_onloan_transfer (
    onloan_transfer_code character(8) NOT NULL,
    from_client_code character(6),
    to_client_code character(6),
    approved_by character(7),
    approved_on timestamp without time zone,
    remarks text,
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_onloan_transfer_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_onloan_transfer_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_onloan_transfer_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_onloan_transfer_item (
    onloan_transfer_code character(8) NOT NULL,
    line integer NOT NULL,
    model_code character varying(16) NOT NULL,
    serial_num character varying(100),
    qty integer NOT NULL,
    warranty_end_date date,
    include_parts boolean DEFAULT false NOT NULL,
    item_key_code character(8),
    onloan_date date
);


--
-- Name: li_part; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part (
    code character varying(16) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    supplier_code character varying(10),
    version character varying(20),
    stock smallint,
    start_date date,
    discontinue_date date,
    min_stock smallint,
    max_stock smallint,
    active_level smallint,
    remarks text,
    warranty_month smallint,
    large_file_name character varying(200),
    small_file_name character varying(200),
    standard_selling_price double precision,
    max_discount double precision,
    cost double precision,
    free_ma_not_include_part boolean DEFAULT false,
    charge_ma_include_part boolean,
    serviceman_std_level smallint DEFAULT 0,
    delivery_points double precision DEFAULT 0,
    pm_points double precision DEFAULT 0,
    inhouse_points double precision DEFAULT 0
);


--
-- Name: li_part_bill_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_bill_status (
    code character(36) NOT NULL,
    client_code character(6),
    document_type character(2),
    document_key character varying(36),
    record_key character varying(36),
    repair_item_key_code character(8),
    repair_part_code character varying(16),
    repair_datetime timestamp without time zone,
    part_code character varying(16),
    qty integer,
    bill_status character(2),
    updated_by character(7),
    updated_on timestamp without time zone,
    remark character varying(200)
);


--
-- Name: li_part_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_item (
    part_code character varying(16) NOT NULL,
    model_code character varying(16) NOT NULL
);


--
-- Name: li_part_serviceman; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_serviceman (
    serviceman_code character(7) NOT NULL,
    part_code character varying(16) NOT NULL,
    qty integer,
    onloan_qty integer
);


--
-- Name: li_part_stock_in; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_stock_in (
    code character(8) NOT NULL,
    supplier_code character varying(10),
    dn_num character varying(20),
    delivery_date date,
    file_name character(200),
    po_num character varying(20),
    create_staff character(7),
    create_date timestamp without time zone,
    is_confirm boolean DEFAULT false,
    confirm_staff character(7),
    confirm_date timestamp without time zone,
    remark text
);


--
-- Name: li_part_stock_in_assign_ih; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_stock_in_assign_ih (
    part_stock_in_code character(8) NOT NULL,
    part_code character varying(16) NOT NULL,
    inhouse_code character varying(7) NOT NULL,
    qty integer
);


--
-- Name: li_part_stock_in_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_part_stock_in_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_part_stock_in_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_stock_in_item (
    part_stock_in_code character(8) NOT NULL,
    part_code character varying(16) NOT NULL,
    qty integer,
    warranty_expiry date,
    unit_price double precision
);


--
-- Name: li_part_stock_out; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_stock_out (
    key_code character(8) NOT NULL,
    desc1 character varying(255),
    create_staff character(7),
    create_date timestamp without time zone,
    receive_staff character(7),
    remarks text,
    approved_by character(7),
    approved_on timestamp without time zone,
    signature_on timestamp without time zone,
    reference_num character varying(30),
    part_stock_out_type character(2)
);


--
-- Name: li_part_stock_out_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_stock_out_item (
    key_code character(8) NOT NULL,
    part_code character varying(16) NOT NULL,
    qty smallint
);


--
-- Name: li_part_writeoff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_writeoff (
    key_code character(8) NOT NULL,
    created_by character(7),
    created_on timestamp without time zone,
    reason character varying(3),
    remark text,
    approved_by character(7),
    approved_on timestamp without time zone
);


--
-- Name: li_part_writeoff_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_part_writeoff_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_part_writeoff_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_part_writeoff_item (
    part_writeoff_code character(8) NOT NULL,
    part_code character varying(16) NOT NULL,
    qty smallint
);


--
-- Name: li_position; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_position (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: li_potential_client; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_potential_client (
    code character(10) NOT NULL,
    potential_client_type character(1),
    status character(1),
    source character(1),
    salesman character(7),
    seito_office_code character(6),
    office_name1 character varying(200),
    office_name2 character varying(200),
    office_tel character varying(30),
    office_fax character varying(20),
    office_address1 character varying(60),
    office_address2 character varying(60),
    office_address3 character varying(60),
    office_region character(3),
    office_country character(3),
    bussiness_type character(2),
    shop_name1 character varying(200),
    shop_name2 character varying(200),
    shop_tel character varying(30),
    shop_fax character varying(20),
    shop_address1 character varying(60),
    shop_address2 character varying(60),
    shop_address3 character varying(60),
    shop_region character(3),
    shop_country character(3),
    requirement text,
    remarks text,
    created_by character(7),
    created_on timestamp without time zone,
    last_modified_by character(7),
    last_modified_on timestamp without time zone
);


--
-- Name: li_potential_client_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_potential_client_contact (
    potential_client_code character(10) NOT NULL,
    sequence smallint NOT NULL,
    name character varying(60),
    tel character varying(20),
    mobile character varying(20),
    fax character varying(20),
    email character varying(60),
    "position" character varying(200),
    main_contact boolean DEFAULT false,
    office boolean DEFAULT false
);


--
-- Name: li_potential_client_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_potential_client_file (
    potential_client_code character(10) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_potential_client_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_potential_client_history (
    potential_client_code character(10) NOT NULL,
    code character(8) NOT NULL,
    created_by character(7),
    created_on timestamp without time zone,
    remarks text
);


--
-- Name: li_problem_cause; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_problem_cause (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    inactive boolean DEFAULT false,
    remarks text
);


--
-- Name: li_problem_cause_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_problem_cause_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_problem_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_problem_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_problem_group; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_problem_group (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    inactive boolean DEFAULT false,
    remarks text
);


--
-- Name: li_problem_group_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_problem_group_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_problem_group_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_problem_group_item (
    problem_group_code character(8) NOT NULL,
    problem_set_code character(8) NOT NULL,
    inactive boolean DEFAULT false,
    remarks text
);


--
-- Name: li_problem_set; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_problem_set (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    inactive boolean DEFAULT false,
    remarks text
);


--
-- Name: li_problem_set_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_problem_set_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_problem_set_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_problem_set_item (
    problem_set_code character(8),
    problem_code character(8) NOT NULL,
    desc1 character varying(200),
    level smallint,
    require_detail boolean,
    desc2 character varying(200),
    points double precision DEFAULT 0,
    problem_type character(2) DEFAULT 'PR'::bpchar,
    inactive boolean DEFAULT false,
    remarks text
);


--
-- Name: li_project; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project (
    code character(9) NOT NULL,
    sale_project_code character(8),
    project_leader character(7),
    team_leader character(7),
    start_date date,
    finish_date date,
    created_by character(7),
    created_on timestamp without time zone,
    remark text,
    rnd_job text,
    stock_out_date date,
    delivery_date date,
    use_date date,
    send_update_contact boolean DEFAULT false,
    terminal_count smallint DEFAULT 0,
    printer_count smallint DEFAULT 0,
    office_install_incentive double precision DEFAULT 0,
    onsite_install_incentive double precision DEFAULT 0
);


--
-- Name: li_project_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_contact (
    project_code character(9) NOT NULL,
    sequence smallint NOT NULL,
    name character varying(60),
    tel character varying(20),
    fax character varying(20),
    email character varying(60),
    "position" character varying(200),
    mobile character varying(10),
    shop_main_contact boolean DEFAULT false
);


--
-- Name: li_project_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_job (
    code character(9) NOT NULL,
    sales_project_job_code character(8),
    start_date date,
    finish_date date,
    stock_out_date date
);


--
-- Name: li_project_job_client; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_job_client (
    project_job_code character(9) NOT NULL,
    client_code character(6) NOT NULL,
    non_warranty_client boolean DEFAULT false,
    contact character varying(200),
    contact_tel character varying(50),
    start_datetime timestamp without time zone,
    finish_datetime timestamp without time zone,
    incentive_point double precision,
    remark text
);


--
-- Name: li_project_job_client_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_job_client_job (
    project_job_code character(9) NOT NULL,
    client_code character(6) NOT NULL,
    job_index smallint NOT NULL,
    handle_by character(7),
    start_date date,
    finish_date date,
    created_by character(7),
    created_timestamp timestamp without time zone,
    file_name character varying(200),
    default_incentive_point double precision,
    adjust_incentive_point double precision,
    remark text
);


--
-- Name: li_project_job_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_job_type (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_project_job_type_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_project_job_type_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999
    CACHE 1
    CYCLE;


--
-- Name: li_project_outstanding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_outstanding (
    project_code character(9) NOT NULL,
    line smallint NOT NULL,
    status character(1),
    desc1 text,
    in_charge character(7),
    target_finish_date date,
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_project_outstanding_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_outstanding_hist (
    project_code character(9) NOT NULL,
    outstanding_line smallint NOT NULL,
    line smallint NOT NULL,
    created_by character(7),
    created_on timestamp without time zone,
    remark text
);


--
-- Name: li_project_schedule; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_schedule (
    project_code character(9) NOT NULL,
    schedule_code character(3) NOT NULL,
    day_before smallint,
    mark_delete boolean
);


--
-- Name: li_project_standby; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_standby (
    project_code character(9) NOT NULL,
    standby_staff character(7) NOT NULL,
    from_datetime timestamp without time zone NOT NULL,
    to_datetime timestamp without time zone
);


--
-- Name: li_project_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_task (
    project_code character(9) NOT NULL,
    task_index smallint NOT NULL,
    project_task_code character(3),
    handle_by character(7),
    complete_date date,
    created_by character(7),
    created_timestamp timestamp without time zone,
    file_name character varying(200),
    default_incentive_point double precision,
    adjust_incentive_point double precision,
    remark text
);


--
-- Name: li_project_task_hd; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_task_hd (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    day_before smallint,
    remark1 text,
    remark2 text,
    sequence smallint,
    compulsory boolean,
    use_in character(1) DEFAULT 'B'::bpchar,
    file_transfer_to_client boolean DEFAULT false,
    file_read_level smallint DEFAULT 0,
    force_upload_file boolean DEFAULT false,
    project_state character(1),
    incentive_method character(1),
    incentive_point double precision
);


--
-- Name: li_project_task_old; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_task_old (
    project_code character(9) NOT NULL,
    task_index smallint NOT NULL,
    project_task_code character(3),
    handle_by character(7),
    upload_by character(7),
    upload_timestamp timestamp without time zone,
    file_name character varying(200),
    remark text,
    ignore_task boolean DEFAULT false,
    complete_date date
);


--
-- Name: li_project_task_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_task_task (
    project_code character(9) NOT NULL,
    project_task_code character(3) NOT NULL,
    default_incentive_point double precision,
    adjust_incentive_point double precision,
    remark text,
    menu_input_count character(1)
);


--
-- Name: li_project_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_project_type (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    training_hour smallint,
    standby_hour smallint,
    install_hour smallint
);


--
-- Name: li_quotation_group; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_quotation_group (
    code character(8) NOT NULL,
    sequence smallint,
    show_title boolean DEFAULT true,
    group_count boolean DEFAULT true,
    maintenance_item boolean DEFAULT false,
    type character(1) DEFAULT 'O'::bpchar
);


--
-- Name: li_quotation_group_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_quotation_group_item (
    quotation_group_code character(8) NOT NULL,
    code character(8) NOT NULL,
    sequence smallint,
    group_count boolean DEFAULT true,
    show_title boolean DEFAULT true,
    payment_item boolean DEFAULT false,
    type character(2) DEFAULT 'NO'::bpchar
);


--
-- Name: li_quotation_item_group_item_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_quotation_item_group_item_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_quotation_selection_group; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_quotation_selection_group (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    quotation_group_item_code character(8),
    type character(1) DEFAULT 'N'::bpchar,
    small_font boolean DEFAULT false,
    payment_percentage smallint DEFAULT 0
);


--
-- Name: li_quotation_selection_group_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_quotation_selection_group_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_remote_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_remote_log (
    datetime timestamp without time zone,
    staff character(7),
    client_code character(6)
);


--
-- Name: li_remote_method; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_remote_method (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_repair_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_repair_record (
    code character(7) NOT NULL,
    in_house_code character(7),
    repair_start_date date,
    repair_finish_date date,
    suggest_trade_in boolean,
    trade_in_reason character(3),
    repair_by character(7),
    remarks text
);


--
-- Name: li_repair_record_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_repair_record_file (
    in_house_record_code character(7),
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    file bytea,
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_repair_record_problem_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_repair_record_problem_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_report; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_report (
    report_id character(5) NOT NULL,
    system_id character(10),
    group_code character(2),
    level_group character(1),
    level smallint,
    setting text,
    type character(2),
    web_report boolean,
    date_range boolean DEFAULT true,
    email_subject text,
    email_content text
);


--
-- Name: li_rnd_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_rnd_job (
    job_id smallint NOT NULL,
    rnd_job_number character varying(8),
    product_module character varying(3),
    program_sub_version character varying(10),
    job_title character varying(200),
    job_desc text,
    client_code character(6),
    status character(1),
    priority smallint,
    job_remark text,
    create_staff character(7),
    create_date timestamp without time zone,
    request_staff character(7),
    request_date timestamp without time zone,
    special_request character varying(255),
    approve_staff character(7),
    approve_date timestamp without time zone,
    confirm_staff character(7),
    confirm_date timestamp without time zone,
    pi_number character varying(100),
    audit_staff character(7),
    audit_date timestamp without time zone,
    free_approve_staff character(7),
    free_approve_date timestamp without time zone,
    charge_days double precision,
    charge_amt double precision,
    rnd_settings_remarks text,
    pmd_estimate_days double precision,
    pmd_finish_staff character(7),
    pmd_finish_date date,
    pmd_finish_update_staff character(7),
    pmd_finish_update_date timestamp without time zone,
    pmd_url text,
    pmd_program_version character varying(100),
    pmd_remarks text,
    last_modified_staff character(7),
    last_modified_datetime timestamp without time zone,
    developed_email_sent text
);


--
-- Name: li_rnd_job_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_rnd_job_file (
    job_id smallint NOT NULL,
    file_index smallint NOT NULL,
    file_type character varying(3),
    file_desc character varying(200),
    file_date timestamp without time zone,
    file_by character(7),
    file_name character varying(200),
    file_size bigint
);


--
-- Name: li_rnd_job_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_rnd_job_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 2147483647
    CACHE 1
    CYCLE;


--
-- Name: li_rnd_job_module; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_rnd_job_module (
    code character varying(3) NOT NULL,
    short_name character varying(50),
    name text,
    sequence smallint,
    developed_email_to text,
    developed_email_cc text
);


--
-- Name: li_rnd_job_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_rnd_job_version (
    code character varying(13) NOT NULL,
    module character varying(3),
    sub_version character varying(10),
    release_date date,
    released boolean,
    check_release_staff character(7),
    check_release_date timestamp without time zone,
    remarks text
);


--
-- Name: li_rnd_job_work_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_rnd_job_work_staff (
    job_id smallint NOT NULL,
    index smallint NOT NULL,
    estimate_days double precision,
    estimate_update_staff character(7),
    estimate_update_date timestamp without time zone,
    work_staff character(7),
    work_days double precision,
    work_update_date timestamp without time zone,
    finish_date timestamp without time zone
);


--
-- Name: li_sale_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_item (
    code character(8) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_sale_item_detail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_item_detail (
    sale_item_code character(8) NOT NULL,
    equipment_type_code character varying(16) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    countas character(2),
    compulsory boolean
);


--
-- Name: li_sale_project; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project (
    code character(8) NOT NULL,
    pi_number character varying(60),
    job_number character varying(60),
    contract_number character varying(60),
    client_code character(6),
    salesman_code character(7),
    stock_out_date date,
    delivery_date date,
    use_date date,
    require_flower boolean,
    require_rnd boolean,
    training_session smallint,
    standby_session double precision,
    requested_by character(7),
    requested_on timestamp without time zone,
    salesman_approved_by character(7),
    salesman_approved_on timestamp without time zone,
    sales_manager_approved_by character(7),
    sales_manager_approved_on timestamp without time zone,
    project_approved_by character(7),
    project_approved_on timestamp without time zone,
    project_accepted_by character(7),
    project_accepted_on timestamp without time zone,
    remark text,
    project_type character(3),
    account_approved_by character varying(7),
    account_approved_on timestamp without time zone,
    warranty_approved_by character varying(7),
    warranty_approved_on timestamp without time zone,
    warranty_type character(2),
    normal_service_start time without time zone,
    normal_service_end time without time zone,
    holiday_service_start time without time zone,
    holiday_service_end time without time zone,
    free_hour_service smallint,
    created_by character varying(7),
    created_on timestamp without time zone,
    business_partner_code character varying(10),
    stock_out_code character(8),
    contact_name_2nd_payment character varying(60),
    contact_tel_email_2nd_payment character varying(200)
);


--
-- Name: li_sale_project_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sale_project_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_sale_project_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project_file (
    sale_project_code character(8) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_sale_project_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sale_project_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_sale_project_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project_item (
    sale_project_code character(8) NOT NULL,
    sequence smallint NOT NULL,
    sale_item_code character(8),
    equipment_type_code character varying(16),
    model_code character varying(16),
    qty smallint,
    provide_type character(1),
    remark text,
    with_ma boolean,
    version character varying(10),
    mark_delete boolean DEFAULT false,
    edited_by character varying(7),
    edited_on timestamp without time zone,
    account_remark text,
    warranty_type character(2),
    code character(8) NOT NULL
);


--
-- Name: li_sale_project_item_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sale_project_item_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_sale_project_item_temp; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project_item_temp (
    sale_project_code character(8) NOT NULL,
    sequence smallint NOT NULL,
    sale_item_code character(8),
    equipment_type_code character varying(16),
    model_code character varying(16),
    qty smallint,
    provide_type character(1),
    remark text,
    with_ma boolean,
    version character varying(10),
    mark_delete boolean DEFAULT false,
    edited_by character varying(7),
    edited_on timestamp without time zone,
    account_remark text,
    warranty_type character(2),
    code character(8) NOT NULL
);


--
-- Name: li_sale_project_submit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project_submit_log (
    sale_project_code character(8) NOT NULL,
    code character(8) NOT NULL,
    submited_by character(7),
    submited_on timestamp without time zone,
    rejected_by character(7),
    rejected_on timestamp without time zone,
    reason text
);


--
-- Name: li_sale_project_submit_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sale_project_submit_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_sale_project_temp; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sale_project_temp (
    code character(8) NOT NULL,
    pi_number character varying(60),
    job_number character varying(60),
    contract_number character varying(60),
    client_code character(6),
    salesman_code character(7),
    stock_out_date date,
    delivery_date date,
    use_date date,
    require_flower boolean,
    require_rnd boolean,
    training_session smallint,
    standby_session double precision,
    requested_by character(7),
    requested_on timestamp without time zone,
    salesman_approved_by character(7),
    salesman_approved_on timestamp without time zone,
    sales_manager_approved_by character(7),
    sales_manager_approved_on timestamp without time zone,
    project_approved_by character(7),
    project_approved_on timestamp without time zone,
    project_accepted_by character(7),
    project_accepted_on timestamp without time zone,
    remark text,
    project_type character(3),
    account_approved_by character varying(7),
    account_approved_on timestamp without time zone,
    warranty_approved_by character varying(7),
    warranty_approved_on timestamp without time zone,
    warranty_type character(2),
    normal_service_start time without time zone,
    normal_service_end time without time zone,
    holiday_service_start time without time zone,
    holiday_service_end time without time zone,
    free_hour_service smallint,
    created_by character varying(7),
    created_on timestamp without time zone,
    business_partner_code character varying(10),
    stock_out_code character(8)
);


--
-- Name: li_sales_lead; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_lead (
    code character(10) NOT NULL,
    sales_lead_type character(1),
    status character(1),
    source character(1),
    sales_team_code character(5),
    salesman character(7),
    seito_office_code character(6),
    office_name1 character varying(200),
    office_name2 character varying(200),
    office_tel character varying(30),
    office_fax character varying(20),
    office_email character varying(60),
    office_address1 character varying(60),
    office_address2 character varying(60),
    office_address3 character varying(60),
    office_region character(3),
    office_country character(3),
    bussiness_type character(2),
    shop_name1 character varying(200),
    shop_name2 character varying(200),
    shop_tel character varying(30),
    shop_fax character varying(20),
    shop_email character varying(60),
    shop_type character(1),
    shop_address1 character varying(60),
    shop_address2 character varying(60),
    shop_address3 character varying(60),
    shop_region character(3),
    shop_country character(3),
    requirement text,
    remarks text,
    created_by character(7),
    created_on timestamp without time zone,
    last_modified_by character(7),
    last_modified_on timestamp without time zone
);


--
-- Name: li_sales_lead_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_lead_contact (
    sales_lead_code character(10) NOT NULL,
    sequence smallint NOT NULL,
    name character varying(60),
    tel character varying(20),
    mobile character varying(20),
    fax character varying(20),
    email character varying(60),
    "position" character varying(200),
    main_contact boolean DEFAULT false,
    office boolean DEFAULT false
);


--
-- Name: li_sales_lead_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_lead_file (
    sales_lead_code character(10) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_sales_lead_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_lead_history (
    sales_lead_code character(10) NOT NULL,
    code character(8) NOT NULL,
    created_by character(7),
    created_on timestamp without time zone,
    remarks text
);


--
-- Name: li_sales_project_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_project_job (
    code character(8) NOT NULL,
    client_code character(6),
    project_job_type character(3),
    project_job_desc text,
    salesman_code character(7),
    contact character varying(200),
    contact_tel character varying(50),
    contract_number character varying(60),
    hardware_provide_by character(1),
    cod_amount double precision,
    require_delivey_note boolean,
    standby smallint,
    non_warranty_client boolean,
    rnd_complete_date date,
    rnd_job character varying(20),
    stock_out_date date,
    expected_complete_date date,
    require_job_day double precision,
    require_express_date date,
    requested_by character(7),
    requested_on timestamp without time zone,
    sales_manager_approved_by character(7),
    sales_manager_approved_on timestamp without time zone,
    project_approved_by character(7),
    project_approved_on timestamp without time zone,
    project_accepted_by character(7),
    project_accepted_on timestamp without time zone,
    created_by character(7),
    created_on timestamp without time zone,
    account_approved_by character(7),
    account_approved_on timestamp without time zone
);


--
-- Name: li_sales_project_job_client; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_project_job_client (
    sales_project_job_code character(8) NOT NULL,
    client_code character(6) NOT NULL,
    non_warranty_client boolean DEFAULT false,
    contact character varying(200),
    contact_tel character varying(50),
    remark text
);


--
-- Name: li_sales_project_job_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sales_project_job_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_sales_project_job_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_project_job_file (
    sales_project_job_code character(8) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_sales_project_job_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sales_project_job_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_sales_project_job_submit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_project_job_submit_log (
    sales_project_job_code character(8) NOT NULL,
    code character(8) NOT NULL,
    submited_by character(7),
    submited_on timestamp without time zone,
    rejected_by character(7),
    rejected_on timestamp without time zone,
    reason text
);


--
-- Name: li_sales_project_job_submit_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sales_project_job_submit_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_sales_team; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_team (
    code character(5) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: li_sales_team_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sales_team_member (
    sales_team_code character(5) NOT NULL,
    staff_code character(7) NOT NULL,
    member_type character(1)
);


--
-- Name: li_scan_serial; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_scan_serial (
    code character(8) NOT NULL,
    scan_type character(2) NOT NULL,
    scan_time timestamp without time zone,
    model_code character varying(16) NOT NULL,
    serial_num character varying(100) NOT NULL,
    scaned_staff character(7),
    imported_staff character(7),
    item_key_code character(8)
);


--
-- Name: li_scan_serial_seq_si; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_scan_serial_seq_si
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_scan_serial_seq_so; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_scan_serial_seq_so
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_seito_serial; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_seito_serial (
    serial character(8) NOT NULL,
    model_code character varying(16),
    hardware_serial character varying(100)
);


--
-- Name: li_seito_serial_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_seito_serial_seq
    START WITH 2100001
    INCREMENT BY 1
    MINVALUE 2100001
    MAXVALUE 2999999
    CACHE 1
    CYCLE;


--
-- Name: li_serv_equip_model_bal_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_serv_equip_model_bal_hist (
    code character(9) NOT NULL,
    create_date date,
    create_datetime timestamp without time zone,
    create_staff character(7),
    model_code character varying(16),
    ref_table character varying(30),
    ref_table_key character varying(20),
    document_type character(2),
    action_type character(2),
    previous_balance integer,
    previous_onloan_balance integer,
    qty integer,
    balance integer,
    onloan_balance integer
);


--
-- Name: li_service_equip_onloan; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_equip_onloan (
    code character(8) NOT NULL,
    client_code character(6),
    item_key_code character(8),
    equ_num character(8),
    model_num character varying(16),
    onloan_sr_num character(8),
    remark text,
    completed boolean,
    pick_by character(7),
    pick_on timestamp without time zone,
    return_by character(7),
    return_on timestamp without time zone,
    receive_by character(7),
    receive_on timestamp without time zone,
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_service_equip_onloan_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_equip_onloan_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_equipment_model_balance_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_equipment_model_balance_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_attachment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_attachment (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_service_record_attachment_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_attachment_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_inhouse_collect_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_inhouse_collect_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_inhouse_return_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_inhouse_return_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_onloan_lend_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_onloan_lend_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_onloan_return_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_onloan_return_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_part_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_part_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_problem_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_problem_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_se_part_col; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_se_part_col (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    line smallint,
    sr_problem_code character(8),
    item_key_code character(8),
    equipment_num character(6),
    model_num character varying(16),
    serial_num character varying(100),
    part_code character varying(16),
    "position" text,
    location character(8),
    location_additional character varying(10),
    remark text
);


--
-- Name: li_service_record_se_part_col_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_se_part_col_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_se_part_use; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_se_part_use (
    sr_number character(8) NOT NULL,
    code character(8) NOT NULL,
    line smallint,
    sr_problem_code character(8),
    item_key_code character(8),
    equipment_num character(6),
    model_num character varying(16),
    serial_num character varying(100),
    part_code character varying(16),
    "position" text,
    location character(8),
    location_additional character varying(10),
    remark text
);


--
-- Name: li_service_record_se_part_use_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_service_record_se_part_use_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_service_record_serviceman; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_service_record_serviceman (
    sr_number character(8) NOT NULL,
    create_staff character(7),
    create_datetime timestamp without time zone,
    assign_staff character(7),
    status character(2),
    use_staff character(7),
    void_staff character(7),
    void_datetime timestamp without time zone
);


--
-- Name: li_serviceman_part_balance_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_serviceman_part_balance_hist (
    code character(9) NOT NULL,
    create_date date,
    create_datetime timestamp without time zone,
    create_staff character(7),
    serviceman_code character(7),
    part_code character varying(16),
    ref_table character varying(30),
    ref_table_key character varying(20),
    document_type character(2),
    action_type character(2),
    previous_balance integer,
    previous_onloan_balance integer,
    qty integer,
    balance integer,
    onloan_balance integer,
    item_key_code character(8)
);


--
-- Name: li_serviceman_part_balance_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_serviceman_part_balance_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_serviceman_repair_equip_type_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_serviceman_repair_equip_type_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_sign_io; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sign_io (
    code character(8) NOT NULL,
    data_type character(2),
    io_date date,
    create_datetime timestamp without time zone,
    io_datetime timestamp without time zone,
    staff character(7),
    io_gate character varying(10),
    io_type character(1),
    remark text,
    io_out_datetime timestamp without time zone
);


--
-- Name: li_sign_io_backup; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sign_io_backup (
    code character(8) NOT NULL,
    data_type character(2),
    io_date date,
    create_datetime timestamp without time zone,
    io_datetime timestamp without time zone,
    staff character(7),
    io_gate character(5),
    io_type character(1),
    remark text,
    io_out_datetime timestamp without time zone
);


--
-- Name: li_sign_io_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sign_io_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_sms_io; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sms_io (
    code character(8) NOT NULL,
    create_datetime timestamp without time zone,
    sms_datetime timestamp without time zone,
    staff character(7),
    client_code character(6),
    io_type character(1),
    remark text,
    sms_out_datetime timestamp without time zone
);


--
-- Name: li_sms_io_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sms_io_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_sms_io_old; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_sms_io_old (
    code character(8) NOT NULL,
    create_datetime timestamp without time zone,
    sms_datetime timestamp without time zone,
    staff character(7),
    client_code character(6),
    io_type character(1),
    remark text,
    sms_out_datetime timestamp without time zone
);


--
-- Name: li_sms_io_old_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sms_io_old_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_staff_repair_equip_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_staff_repair_equip_type (
    code character(8) NOT NULL,
    staff character(7),
    equipment_type_code character varying(16)
);


--
-- Name: li_stock_model_action; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_model_action (
    code character(2) NOT NULL,
    desc1 character varying(40),
    desc2 character varying(40)
);


--
-- Name: li_stock_model_balance_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_model_balance_hist (
    code character(9) NOT NULL,
    create_date date,
    create_datetime timestamp without time zone,
    create_staff character(7),
    model_code character varying(16),
    ref_table character varying(30),
    ref_table_key character varying(20),
    document_type character(2),
    action_type character(2),
    previous_balance integer,
    previous_onloan_balance integer,
    qty integer,
    balance integer,
    onloan_balance integer,
    previous_ih_balance integer DEFAULT 0,
    ih_balance integer DEFAULT 0
);


--
-- Name: li_stock_model_balance_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_model_balance_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_model_onloan_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_model_onloan_hist (
    code integer NOT NULL,
    model_code character varying(16),
    serial_num character varying(100),
    qty smallint,
    stock_out_code character(8),
    stock_return_code character(8),
    stock_return_table character varying(30),
    item_key_code character(8)
);


--
-- Name: li_stock_model_onloan_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_model_onloan_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_out; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_out (
    key_code character(8) NOT NULL,
    desc1 character varying(255),
    create_staff character(7),
    create_date timestamp without time zone,
    receive_staff character(7),
    remarks text,
    stock_out_type character(2),
    verify_by character(7),
    verify_on timestamp without time zone,
    signature_on timestamp without time zone,
    reference_num character varying(30),
    client_code character(6),
    expect_return_date date,
    approved_by character(7),
    invoice_num character varying(30),
    on_loan_service_equipment boolean,
    print_tradein_dn character(8),
    requested_by character(7),
    previous_onloan_key_code character(8)
);


--
-- Name: li_stock_out_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_out_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_out_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_out_file (
    stock_out_code character(8) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_stock_out_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_out_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_out_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_out_item (
    key_code character(8) NOT NULL,
    line smallint NOT NULL,
    serial_num character varying(100),
    model_code character varying(16),
    qty smallint,
    fixed_asset_num character varying(20),
    location character varying(30),
    equipment_num character(6),
    item_key_code character(8),
    inhouse_code character(7),
    new_inhouse_code character(7)
);


--
-- Name: li_stock_out_reserve; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_out_reserve (
    key_code character(8) NOT NULL,
    model_code character varying(16) NOT NULL,
    qty integer
);


--
-- Name: li_stock_out_tradein; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_out_tradein (
    stock_out_code character(8) NOT NULL,
    line integer NOT NULL,
    description text,
    qty integer DEFAULT 0 NOT NULL
);


--
-- Name: li_stock_part_action; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_part_action (
    code character(2) NOT NULL,
    desc1 character varying(40),
    desc2 character varying(40)
);


--
-- Name: li_stock_part_balance_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_part_balance_hist (
    code character(9) NOT NULL,
    create_date date,
    create_datetime timestamp without time zone,
    create_staff character(7),
    part_code character varying(16),
    ref_table character varying(30),
    ref_table_key character varying(20),
    document_type character(2),
    action_type character(2),
    previous_balance integer,
    qty integer,
    balance integer
);


--
-- Name: li_stock_part_balance_hist_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_part_balance_hist_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_return; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_return (
    key_code character(8) NOT NULL,
    desc1 character varying(255),
    create_staff character(7),
    create_date timestamp without time zone,
    return_staff character(7),
    remarks text,
    stock_return_type character(2),
    approved_by character(7),
    approved_on timestamp without time zone,
    signature_on timestamp without time zone,
    reference_num character varying(30),
    client_code character(6),
    onloan_service_equipment boolean
);


--
-- Name: li_stock_return_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_stock_return_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_stock_return_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_stock_return_item (
    key_code character(8) NOT NULL,
    line smallint NOT NULL,
    serial_num character varying(100),
    model_code character varying(16),
    qty smallint,
    is_delivered boolean,
    item_key_code character(8)
);


--
-- Name: li_supplier; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_supplier (
    code character varying(10) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    addr1 character varying(60),
    addr2 character varying(60),
    addr3 character varying(60),
    tel character varying(50),
    salesman1 character varying(200),
    salesman2 character varying(200),
    salesman1tel character varying(50),
    salesman2tel character varying(50),
    remarks text,
    country_code character(3)
);


--
-- Name: li_supplier_dn; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_supplier_dn (
    code character(8) NOT NULL,
    supplier_code character varying(10),
    dn_num character varying(20),
    delivery_date date,
    file_name character(200),
    po_num character varying(20),
    reference_num character varying(30),
    created_by character(7),
    created_on timestamp without time zone
);


--
-- Name: li_supplier_dn_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_supplier_dn_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: li_supplier_dn_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_supplier_dn_item (
    supplier_dn_code character(8) NOT NULL,
    model_code character varying(16) NOT NULL,
    serial_num character varying(100) NOT NULL,
    warranty_expiry date,
    item_key_code character(8)
);


--
-- Name: li_sytem_position_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_sytem_position_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999998
    CACHE 1
    CYCLE;


--
-- Name: li_writeoff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_writeoff (
    key_code character(8) NOT NULL,
    type character(1) NOT NULL,
    staff character(7),
    datetime timestamp without time zone,
    action_date date,
    reason character varying(3),
    remark text,
    approved_by character(7),
    approved_on timestamp without time zone
);


--
-- Name: li_writeoff_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_writeoff_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_writeoff_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_writeoff_file (
    writeoff_code character(8) NOT NULL,
    code character(8) NOT NULL,
    file_desc character varying(200),
    file_name character varying(200),
    upload_by character(7),
    upload_datetime timestamp without time zone
);


--
-- Name: li_writeoff_file_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.li_writeoff_file_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: li_writeoff_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.li_writeoff_item (
    key_code character(8) NOT NULL,
    type character(1) NOT NULL,
    model_code character varying(16) NOT NULL,
    serial_num character varying(100) NOT NULL,
    last_status character(2),
    item_key_code character(8)
);


--
-- Name: mn_api_user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_api_user (
    staff character(7) NOT NULL,
    username character varying(60),
    password text,
    suspended boolean
);


--
-- Name: mn_approval_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_approval_staff (
    approval_type character(3) NOT NULL,
    approval_staff character(7) NOT NULL,
    line smallint NOT NULL,
    department_code character(3),
    staff_code character(7),
    last_updated_datetime timestamp without time zone,
    last_updated_by character(7)
);


--
-- Name: mn_approval_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_approval_type (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: mn_bus; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_bus (
    bus_company character varying(10) NOT NULL,
    bus_no character varying(10) NOT NULL,
    cyclic boolean DEFAULT false,
    from_desc1 character varying(200),
    from_desc2 character varying(200),
    to_desc1 character varying(200),
    to_desc2 character varying(200),
    non_ac_fare double precision,
    ac_fare double precision,
    update boolean DEFAULT false,
    special character(1)
);


--
-- Name: mn_bus_route; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_bus_route (
    bus_company character varying(10) NOT NULL,
    bus_no character varying(10) NOT NULL,
    direction smallint NOT NULL,
    bus_stop_no smallint NOT NULL,
    bus_stop_name1 character varying(200),
    bus_stop_name2 character varying(200),
    address1 character varying(200),
    address2 character varying(200),
    non_ac_fare double precision,
    ac_fare double precision
);


--
-- Name: mn_bus_section_fare; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_bus_section_fare (
    bus_company character varying(10) NOT NULL,
    bus_no character varying(10) NOT NULL,
    direction smallint NOT NULL,
    bus_stop_no smallint NOT NULL,
    from_desc1 character varying(200),
    from_desc2 character varying(200),
    to_desc1 character varying(200),
    to_desc2 character varying(200),
    from_address1 character varying(200),
    from_address2 character varying(200),
    to_address1 character varying(200),
    to_address2 character varying(200),
    non_ac_fare double precision,
    ac_fare double precision
);


--
-- Name: mn_business_trip_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_business_trip_record (
    code character(8) NOT NULL,
    staff character(7),
    start_date date,
    end_date date,
    country character(3),
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone,
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    client_name character varying(200),
    trip_desc text,
    hotel_name character varying(250),
    hotel_rate double precision,
    flight_number character varying(20),
    flight_fee double precision,
    allowance_given double precision,
    travel_insurance boolean,
    business_trip_type character(3),
    city character varying(200),
    insurance_policy_no character varying(20),
    contacted_person text
);


--
-- Name: mn_business_trip_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_business_trip_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_country; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_country (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: mn_department; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_department (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    department_head character(7),
    department_email character varying(200)
);


--
-- Name: mn_disciplined_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_disciplined_record (
    code character(8) NOT NULL,
    date date,
    year character(4),
    month character(2),
    create_staff character(7),
    create_datetime timestamp without time zone
);


--
-- Name: mn_disciplined_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_disciplined_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_disciplined_record_detail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_disciplined_record_detail (
    disciplined_code character(8) NOT NULL,
    staff character(7) NOT NULL,
    disciplined boolean
);


--
-- Name: mn_door; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_door (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    ip_address character varying(200),
    port integer,
    update_io boolean DEFAULT true,
    main_in boolean DEFAULT true
);


--
-- Name: mn_door_access; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_door_access (
    door_code character(3) NOT NULL,
    staff_code character(7) NOT NULL,
    access boolean,
    delete_record boolean,
    sync boolean
);


--
-- Name: mn_door_access_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_door_access_log (
    code character(36) NOT NULL,
    door_code character(3),
    staff_code character(7),
    io_type character(1),
    io_time timestamp without time zone,
    card_no character varying(12),
    event character(7),
    user_id character varying(5)
);


--
-- Name: mn_duty_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_duty_record (
    code character(8) NOT NULL,
    date date,
    type character(2),
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone
);


--
-- Name: mn_duty_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_duty_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_duty_record_detail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_duty_record_detail (
    duty_code character(8) NOT NULL,
    code character(8) NOT NULL,
    staff character(7),
    sat_type character(2)
);


--
-- Name: mn_duty_record_detail_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_duty_record_detail_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_duty_request; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_duty_request (
    code character(8) NOT NULL,
    staff character(7),
    duty_date date,
    start_time time without time zone,
    end_time time without time zone,
    create_staff character(7),
    create_datetime timestamp without time zone,
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    reason text,
    remark text
);


--
-- Name: mn_duty_request_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_duty_request_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_file2; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_file2 (
    parent_table_key character varying(16) NOT NULL,
    table_name character varying(30) NOT NULL,
    table_key character varying(10) NOT NULL,
    file bytea,
    mark_update boolean,
    last_update_time timestamp without time zone
);


--
-- Name: mn_incentive_adjustment_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_incentive_adjustment_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_leave_bal_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_leave_bal_hist (
    code character(8) NOT NULL,
    leave_code character(8),
    staff character(7),
    type character(2),
    action_type character(2),
    last_bal double precision,
    qty double precision,
    new_bal double precision,
    count_al boolean,
    count_ot boolean,
    create_staff character(7),
    create_datetime timestamp without time zone,
    fiscal_year character(4)
);


--
-- Name: mn_leave_bal_hist_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_leave_bal_hist_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_leave_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_leave_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1;


--
-- Name: mn_leave_record_detail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_leave_record_detail (
    leave_code character(8) NOT NULL,
    code character(8) NOT NULL,
    date date,
    day_type character(2),
    start_time time without time zone,
    end_time time without time zone
);


--
-- Name: mn_leave_record_detail_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_leave_record_detail_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_leave_record_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_leave_record_type (
    code character(2) NOT NULL,
    desc1 character varying(60),
    desc2 character varying(60)
);


--
-- Name: mn_light_rail_fare; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_light_rail_fare (
    from_light_rail_station_id smallint NOT NULL,
    to_light_rail_station_id smallint NOT NULL,
    fare double precision,
    update_fare boolean DEFAULT false
);


--
-- Name: mn_light_rail_station; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_light_rail_station (
    id smallint NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: mn_locale; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_locale (
    fld_locale_code character(5) NOT NULL,
    fld_name character varying(200),
    fld_short_name character varying(10),
    fld_lang_index character(1),
    fld_ui_default character(1),
    fld_icon_path character varying(255),
    fld_data_default character(1)
);


--
-- Name: mn_mtr_fare; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_mtr_fare (
    from_mtr_station_id smallint NOT NULL,
    to_mtr_station_id smallint NOT NULL,
    fare double precision,
    update_fare boolean DEFAULT false
);


--
-- Name: mn_mtr_line; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_mtr_line (
    id smallint NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: mn_mtr_line_station; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_mtr_line_station (
    mtr_line_id smallint NOT NULL,
    mtr_station_id smallint NOT NULL
);


--
-- Name: mn_mtr_station; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_mtr_station (
    id smallint NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200)
);


--
-- Name: mn_notice; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_notice (
    code character(3) NOT NULL,
    desc1 character varying(200),
    desc2 character varying(200),
    subject text,
    content text,
    report_id character(5),
    send_type character(1),
    send_time character varying(30),
    lang_type character varying(20),
    expiry_day smallint
);


--
-- Name: mn_notice_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_notice_log (
    code character(8) NOT NULL,
    email_datetime timestamp without time zone,
    notice_code character(3),
    to_address text,
    subject text,
    content text,
    from_address text,
    attachment text,
    email_success boolean,
    email_log text,
    last_update_datetime timestamp without time zone
);


--
-- Name: mn_notice_mail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_notice_mail (
    notice_code character(3) NOT NULL,
    email_type character(1) NOT NULL,
    email character varying(60) NOT NULL,
    main_receive boolean DEFAULT false,
    send_to boolean DEFAULT false,
    send_field character(1) DEFAULT 'T'::bpchar
);


--
-- Name: mn_office_calendar_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_office_calendar_log (
    code character(8) NOT NULL,
    post_datetime timestamp without time zone,
    ics_key character varying(60),
    event_id character varying(300),
    action character(1),
    content text,
    post_success boolean,
    post_log text,
    last_update_datetime timestamp without time zone
);


--
-- Name: mn_office_calendar_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_office_calendar_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_outdoor_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_outdoor_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_outlet; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_outlet (
    code character(5) NOT NULL,
    internal_code character varying(20),
    desc1 character varying(30),
    desc2 character varying(30),
    tel1 character varying(20),
    tel2 character varying(20),
    fax character varying(20),
    add_1 character varying(60),
    add_2 character varying(60),
    add_3 character varying(60),
    region character(3),
    zip character(10),
    status character(1),
    status_datetime timestamp without time zone,
    shop_manager character varying(30),
    remark text
);


--
-- Name: mn_outlet_grp_det; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_outlet_grp_det (
    code character(5) NOT NULL,
    outlet character(5) NOT NULL
);


--
-- Name: mn_outlet_hd; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_outlet_hd (
    code character(5) NOT NULL,
    type character(1),
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: mn_position; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_position (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: mn_promote; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_promote (
    code character(7) NOT NULL,
    input_staff character(7),
    input_datetime timestamp without time zone,
    eff_date date NOT NULL,
    outlet character(5),
    dept character(3),
    post character(3),
    salary double precision,
    updated boolean,
    type character(1)
);


--
-- Name: mn_region; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_region (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    country_code character(3)
);


--
-- Name: mn_report; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_report (
    report_id character(5) NOT NULL,
    system_id character(10),
    group_code character(2),
    level_group character(1),
    level smallint,
    setting text,
    type character(2),
    web_report boolean,
    date_range boolean DEFAULT true,
    email_subject text,
    email_content text
);


--
-- Name: mn_right_grp_det; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_right_grp_det (
    g_code character varying(12) NOT NULL,
    r_code character varying(12) NOT NULL,
    value character varying(36),
    d_value text
);


--
-- Name: mn_right_grp_hd; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_right_grp_hd (
    code character varying(12) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30)
);


--
-- Name: mn_s_rights; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_s_rights (
    staff character(7) NOT NULL,
    outlet character(5) NOT NULL,
    r_group character varying(36) NOT NULL,
    d_group text
);


--
-- Name: mn_shift_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_shift_record (
    code character(8) NOT NULL,
    type character(2),
    staff character(7),
    date date,
    day_type character(2),
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone,
    verify_staff character(7),
    verify_datetime timestamp without time zone,
    document_code text,
    client_code character(6),
    job_date date,
    job_from_time time without time zone,
    job_to_time time without time zone,
    ad_hoc boolean
);


--
-- Name: mn_shift_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_shift_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_staff_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_config (
    staff character(7) NOT NULL,
    key character varying(64) NOT NULL,
    value text
);


--
-- Name: mn_staff_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_file (
    staff character(7) NOT NULL,
    file_index smallint NOT NULL,
    file_desc character varying(200),
    file_date date,
    file_by character(7),
    file_level_group character(1),
    file_level smallint,
    file_name character varying(200)
);


--
-- Name: mn_staff_fiscal_leave; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_fiscal_leave (
    staff character(7) NOT NULL,
    fiscal_year character(4) NOT NULL,
    fiscal_leave double precision,
    al_balance double precision,
    halfday_al_bal smallint,
    halfday_ot_bal smallint,
    year_end boolean DEFAULT false
);


--
-- Name: mn_staff_free; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_free (
    staff character(7) NOT NULL,
    quota_left double precision
);


--
-- Name: mn_staff_free_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_free_log (
    staff character(7),
    outlet character(5),
    datetime timestamp without time zone,
    type character(1),
    tran_index integer,
    quota_before double precision,
    quota_after double precision,
    remark character varying(20)
);


--
-- Name: mn_staff_title_hist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_staff_title_hist (
    code character(8) NOT NULL,
    staff character(7),
    effect_date date,
    dept character(3),
    job_title character varying(100),
    remark text,
    create_staff character(7),
    create_datetime timestamp without time zone
);


--
-- Name: mn_staff_title_hist_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_staff_title_hist_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_system_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_system_config (
    key character varying(64) NOT NULL,
    value text
);


--
-- Name: mn_team; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_team (
    code character(3) NOT NULL,
    desc1 character varying(30),
    desc2 character varying(30),
    dept character(3)
);


--
-- Name: mn_travelling; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_travelling (
    code character(8) NOT NULL,
    staff_code character(7),
    travel_date date,
    verify_by character(7),
    verify_on timestamp without time zone,
    remark text
);


--
-- Name: mn_travelling_detail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_travelling_detail (
    travelling_code character(8) NOT NULL,
    sequence smallint NOT NULL,
    travelling_type character(3),
    travelling_num character varying(10),
    travelling_num_desc1 character varying(250),
    travelling_num_desc2 character varying(250),
    direction smallint,
    direction_desc1 character varying(250),
    direction_desc2 character varying(250),
    from_code character varying(250),
    from_desc1 character varying(250),
    from_desc2 character varying(250),
    to_code character varying(250),
    to_desc1 character varying(250),
    to_desc2 character varying(250),
    fare double precision,
    record_type character(2),
    record_key character varying(10),
    remark text,
    from_to_location character(2) DEFAULT 'CC'::bpchar
);


--
-- Name: mn_travelling_record_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_travelling_record_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_working_hour; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_working_hour (
    code character(8) NOT NULL,
    staff character(7),
    start_date date,
    end_date date,
    start_time time without time zone,
    end_time time without time zone
);


--
-- Name: mn_working_hour_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_working_hour_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: mn_zimbra_calendar_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mn_zimbra_calendar_log (
    code character(8) NOT NULL,
    post_datetime timestamp without time zone,
    calendar_name character varying(60),
    ics_key character varying(60),
    content text,
    post_success boolean,
    post_log text,
    last_update_datetime timestamp without time zone
);


--
-- Name: mn_zimbra_calendar_log_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mn_zimbra_calendar_log_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 99999999
    CACHE 1
    CYCLE;


--
-- Name: module_setting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.module_setting (
    module character(2) NOT NULL,
    version character(3),
    outlet character(5) NOT NULL,
    station character(3) NOT NULL,
    setting character varying(64) NOT NULL,
    value text
);


--
-- Name: oper_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oper_log (
    outlet character(5),
    staff character(7),
    datetime timestamp without time zone,
    sales_date date,
    log_type character(4),
    qty1 integer,
    qty2 integer,
    amount1 double precision,
    amount2 double precision,
    remark1 character varying(20),
    remark2 character varying(40)
);


--
-- Name: outdoor_record_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.outdoor_record_view AS
 SELECT mn_outdoor_record.code,
    mn_outdoor_record.type,
    mn_outdoor_record.training_role,
    mn_outdoor_record.handle_staff,
    mn_outdoor_record.arr_datetime,
    mn_outdoor_record.dept_datetime,
    mn_outdoor_record.job_site,
    mn_outdoor_record.job_detail,
    mn_outdoor_record.remark,
    mn_outdoor_record.create_staff,
    mn_outdoor_record.create_datetime,
    mn_outdoor_record.job_user,
    mn_outdoor_record.verify_staff,
    mn_outdoor_record.verify_datetime,
    mn_outdoor_record.ot_hour,
    mn_outdoor_record.incentive_point,
    handlestaff.dept AS department_code
   FROM (public.mn_outdoor_record
     JOIN public.mn_staff handlestaff ON ((mn_outdoor_record.handle_staff = handlestaff.code)));


--
-- Name: outdoor_reocrd_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.outdoor_reocrd_view AS
 SELECT mn_outdoor_record.code,
    mn_outdoor_record.type,
    mn_outdoor_record.handle_staff,
    mn_outdoor_record.arr_datetime,
    mn_outdoor_record.dept_datetime,
    mn_outdoor_record.job_site,
    mn_outdoor_record.job_detail,
    mn_outdoor_record.remark,
    mn_outdoor_record.create_staff,
    mn_outdoor_record.create_datetime,
    mn_outdoor_record.job_user,
    mn_outdoor_record.verify_staff,
    mn_outdoor_record.verify_datetime,
    mn_outdoor_record.ot_hour,
    handlestaff.dept AS department_code
   FROM (public.mn_outdoor_record
     JOIN public.mn_staff handlestaff ON ((mn_outdoor_record.handle_staff = handlestaff.code)));


--
-- Name: part_hist_detail_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.part_hist_detail_view AS
 SELECT dtype,
    code,
    supplier_code,
    desc1,
    desc2,
    reference_num,
    create_date,
    handle_staff,
    receive_staff,
    remarks
   FROM ( SELECT 'PI'::text AS dtype,
            i.code,
            i.supplier_code,
            s.desc1,
            s.desc2,
            i.dn_num AS reference_num,
            i.create_date,
            i.create_staff AS handle_staff,
            NULL::bpchar AS receive_staff,
            i.po_num AS remarks
           FROM (public.li_part_stock_in i
             LEFT JOIN public.li_supplier s ON (((s.code)::text = (i.supplier_code)::text)))
        UNION
         SELECT 'PO'::text AS dtype,
            o.key_code AS code,
            NULL::character varying AS supplier_code,
            o.desc1,
            o.desc1 AS desc2,
            o.reference_num,
            o.create_date,
            o.create_staff AS handle_staff,
            o.receive_staff,
            o.remarks
           FROM public.li_part_stock_out o) part_hist_detail;


--
-- Name: prog_setting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prog_setting (
    outlet character(5) NOT NULL,
    station character(3) NOT NULL,
    setting character varying(64) NOT NULL,
    value text,
    type character(3)
);


--
-- Name: resource_bundle; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resource_bundle (
    id integer NOT NULL,
    bundle character varying(255),
    country_code character(2),
    language_code character(2),
    variant_code character varying(50),
    string_id character varying(200),
    string_value character varying(255)
);


--
-- Name: seli_part_stock_out_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.seli_part_stock_out_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    MAXVALUE 999999
    CACHE 1
    CYCLE;


--
-- Name: shift_record_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.shift_record_view AS
 SELECT mn_shift_record.code,
    mn_shift_record.type,
    mn_shift_record.staff,
    mn_shift_record.date,
    mn_shift_record.day_type,
    mn_shift_record.remark,
    mn_shift_record.create_staff,
    mn_shift_record.create_datetime,
    mn_shift_record.verify_staff,
    mn_shift_record.verify_datetime,
    mn_shift_record.document_code,
    mn_shift_record.client_code,
    mn_shift_record.job_date,
    mn_shift_record.job_from_time,
    mn_shift_record.job_to_time,
    handlestaff.dept AS department_code
   FROM (public.mn_shift_record
     JOIN public.mn_staff handlestaff ON ((mn_shift_record.staff = handlestaff.code)));


--
-- Name: staff_leave_detail_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.staff_leave_detail_view AS
 SELECT lr.code AS leave_code,
    lr.staff AS staff_code,
    staff.name1 AS staff_name1,
    staff.name2 AS staff_name2,
    staff.dept AS department_code,
    department.desc1 AS department_desc1,
    department.desc2 AS department_desc2,
    lr.type AS leave_type,
    lr.start_date AS leave_start_date,
    lrd.start_time AS leave_start_time,
    lr.end_date AS leave_end_date,
    lrd.end_time AS leave_end_time,
    lr.ad_hoc AS ad_hoc_leave,
    lr.remark,
    lr.fiscal_year,
        CASE
            WHEN (lr.action_type = 'DE'::bpchar) THEN lrd.date
            ELSE lr.start_date
        END AS leave_date,
        CASE
            WHEN (lr.action_type = 'DE'::bpchar) THEN lrd.day_type
            ELSE NULL::bpchar
        END AS leave_day_type,
        CASE
            WHEN ((lr.action_type = 'DE'::bpchar) AND ((lr.type = 'OT'::bpchar) OR (lr.type = 'OC'::bpchar))) THEN ((lrd.leave_qty)::numeric)::double precision
            WHEN (lr.action_type = 'DE'::bpchar) THEN (lrd.leave_qty / (8)::double precision)
            ELSE lr.qty
        END AS qty,
        CASE
            WHEN ((lr.type = 'AL'::bpchar) OR (lr.type = 'AC'::bpchar) OR (lr.type = 'SO'::bpchar) OR (lr.type = 'CA'::bpchar) OR (lr.type = 'AF'::bpchar) OR (lr.type = 'RA'::bpchar) OR (lr.type = 'LA'::bpchar)) THEN true
            ELSE false
        END AS count_al,
        CASE
            WHEN ((lr.type = 'OT'::bpchar) OR (lr.type = 'AO'::bpchar) OR (lr.type = 'OC'::bpchar) OR (lr.type = 'CO'::bpchar) OR (lr.type = 'CL'::bpchar) OR (lr.type = 'CM'::bpchar) OR (lr.type = 'BF'::bpchar) OR (lr.type = 'OF'::bpchar) OR (lr.type = 'RO'::bpchar) OR (lr.type = 'CT'::bpchar)) THEN true
            ELSE false
        END AS count_ot
   FROM (((( SELECT mn_leave_record.code,
            mn_leave_record.type,
            mn_leave_record.action_type,
            mn_leave_record.staff,
            mn_leave_record.start_date,
            mn_leave_record.end_date,
            mn_leave_record.qty,
            mn_leave_record.ad_hoc,
            mn_leave_record.remark,
            mn_leave_record.fiscal_year
           FROM public.mn_leave_record
          WHERE ((mn_leave_record.mark_delete IS FALSE) AND (mn_leave_record.verify_staff IS NOT NULL) AND (mn_leave_record.verify_datetime IS NOT NULL))) lr
     LEFT JOIN ( SELECT mn_leave_record_detail.leave_code,
            mn_leave_record_detail.date,
            mn_leave_record_detail.day_type,
            mn_leave_record_detail.start_time,
            mn_leave_record_detail.end_time,
                CASE
                    WHEN (mn_leave_record_detail.day_type = 'FU'::bpchar) THEN ((date_part('epoch'::text, ((mn_leave_record_detail.end_time - mn_leave_record_detail.start_time) - '01:00:00'::interval)) / (3600)::double precision) * ('-1'::integer)::double precision)
                    WHEN (mn_leave_record_detail.day_type = 'AM'::bpchar) THEN ((date_part('epoch'::text, (mn_leave_record_detail.end_time - mn_leave_record_detail.start_time)) / (3600)::double precision) * ('-1'::integer)::double precision)
                    WHEN (mn_leave_record_detail.day_type = 'PM'::bpchar) THEN ((date_part('epoch'::text, (mn_leave_record_detail.end_time - mn_leave_record_detail.start_time)) / (3600)::double precision) * ('-1'::integer)::double precision)
                    ELSE ((date_part('epoch'::text, (mn_leave_record_detail.end_time - mn_leave_record_detail.start_time)) / (3600)::double precision) * ('-1'::integer)::double precision)
                END AS leave_qty
           FROM public.mn_leave_record_detail) lrd ON ((lrd.leave_code = lr.code)))
     LEFT JOIN ( SELECT mn_staff.code,
            mn_staff.name1,
            mn_staff.name2,
            mn_staff.dept
           FROM public.mn_staff) staff ON ((staff.code = lr.staff)))
     LEFT JOIN ( SELECT mn_department.code,
            mn_department.desc1,
            mn_department.desc2
           FROM public.mn_department) department ON ((department.code = staff.dept)));


--
-- Name: staff_outdoorio_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.staff_outdoorio_view AS
 SELECT outdoor_date,
    staff,
    min(outdoor_datetime) AS outdoor_datetime,
    max(outdoor_datetime) AS outdoor_out_datetime
   FROM ( SELECT
                CASE
                    WHEN ((date_part('hour'::text, mn_outdoor_record.arr_datetime) >= (6)::double precision) AND (date_part('hour'::text, mn_outdoor_record.arr_datetime) <= (23)::double precision)) THEN date(mn_outdoor_record.arr_datetime)
                    ELSE (date(mn_outdoor_record.arr_datetime) - 1)
                END AS outdoor_date,
            mn_outdoor_record.arr_datetime AS outdoor_datetime,
            mn_outdoor_record.handle_staff AS staff
           FROM public.mn_outdoor_record
          WHERE ((mn_outdoor_record.arr_datetime IS NOT NULL) AND (mn_outdoor_record.verify_datetime IS NOT NULL))
        UNION
         SELECT
                CASE
                    WHEN ((date_part('hour'::text, mn_outdoor_record.dept_datetime) >= (6)::double precision) AND (date_part('hour'::text, mn_outdoor_record.dept_datetime) <= (23)::double precision)) THEN date(mn_outdoor_record.dept_datetime)
                    ELSE (date(mn_outdoor_record.dept_datetime) - 1)
                END AS outdoor_date,
            mn_outdoor_record.dept_datetime AS outdoor_datetime,
            mn_outdoor_record.handle_staff AS staff
           FROM public.mn_outdoor_record
          WHERE ((mn_outdoor_record.dept_datetime IS NOT NULL) AND (mn_outdoor_record.verify_datetime IS NOT NULL))) outdoor_io
  GROUP BY outdoor_date, staff
  ORDER BY outdoor_date, staff;


--
-- Name: staff_signio_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.staff_signio_view AS
 SELECT io_date,
    staff,
    min(io_datetime) AS io_datetime,
    max(io_datetime) AS io_out_datetime
   FROM ( SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_sign_io.io_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_sign_io.io_datetime) <= (23)::double precision)) THEN date(li_sign_io.io_datetime)
                    ELSE (date(li_sign_io.io_datetime) - 1)
                END AS io_date,
            li_sign_io.io_datetime,
            li_sign_io.staff
           FROM public.li_sign_io
          WHERE (li_sign_io.io_datetime IS NOT NULL)
        UNION
         SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_sign_io.io_out_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_sign_io.io_out_datetime) <= (23)::double precision)) THEN date(li_sign_io.io_out_datetime)
                    ELSE (date(li_sign_io.io_out_datetime) - 1)
                END AS io_date,
            li_sign_io.io_out_datetime AS io_datetime,
            li_sign_io.staff
           FROM public.li_sign_io
          WHERE (li_sign_io.io_out_datetime IS NOT NULL)) sign_io
  GROUP BY io_date, staff
  ORDER BY io_date, staff;


--
-- Name: staff_smsio_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.staff_smsio_view AS
 SELECT sms_date,
    staff,
    min(sms_datetime) AS sms_datetime,
    max(sms_datetime) AS sms_out_datetime
   FROM ( SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_sms_io.sms_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_sms_io.sms_datetime) <= (23)::double precision)) THEN date(li_sms_io.sms_datetime)
                    ELSE (date(li_sms_io.sms_datetime) - 1)
                END AS sms_date,
            li_sms_io.sms_datetime,
            li_sms_io.staff
           FROM public.li_sms_io
          WHERE (li_sms_io.sms_datetime IS NOT NULL)
        UNION
         SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_sms_io.sms_out_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_sms_io.sms_out_datetime) <= (23)::double precision)) THEN date(li_sms_io.sms_out_datetime)
                    ELSE (date(li_sms_io.sms_out_datetime) - 1)
                END AS sms_date,
            li_sms_io.sms_out_datetime AS sms_datetime,
            li_sms_io.staff
           FROM public.li_sms_io
          WHERE (li_sms_io.sms_out_datetime IS NOT NULL)) sms_io
  GROUP BY sms_date, staff
  ORDER BY sms_date, staff;


--
-- Name: staff_srio_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.staff_srio_view AS
 SELECT sr_date,
    staff,
    min(sr_datetime) AS sr_datetime,
    max(sr_datetime) AS sr_out_datetime
   FROM ( SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_service_record.arr_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_service_record.arr_datetime) <= (23)::double precision)) THEN date(li_service_record.arr_datetime)
                    ELSE (date(li_service_record.arr_datetime) - 1)
                END AS sr_date,
            li_service_record.arr_datetime AS sr_datetime,
            li_service_record.handle_staff AS staff
           FROM public.li_service_record
          WHERE ((li_service_record.arr_datetime IS NOT NULL) AND ("substring"((li_service_record.sr_number)::text, 1, 2) = 'SR'::text))
        UNION
         SELECT
                CASE
                    WHEN ((date_part('hour'::text, li_service_record.dept_datetime) >= (6)::double precision) AND (date_part('hour'::text, li_service_record.dept_datetime) <= (23)::double precision)) THEN date(li_service_record.dept_datetime)
                    ELSE (date(li_service_record.dept_datetime) - 1)
                END AS sr_date,
            li_service_record.dept_datetime AS sr_datetime,
            li_service_record.handle_staff AS staff
           FROM public.li_service_record
          WHERE ((li_service_record.dept_datetime IS NOT NULL) AND ("substring"((li_service_record.sr_number)::text, 1, 2) = 'SR'::text))) sr_io
  GROUP BY sr_date, staff
  ORDER BY sr_date, staff;


--
-- Name: stflaps_a1; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stflaps_a1 (
    code character(7),
    name1 character varying(60),
    name2 character varying(60),
    office_location character(2),
    dept character(3),
    io_date date,
    weekday integer,
    sat_type character(2)
);


--
-- Name: stflaps_b1; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stflaps_b1 (
    staff_code character(7),
    name1 character varying(60),
    name2 character varying(60),
    office_location character(2),
    dept character(3),
    department_desc1 character varying(30),
    department_desc2 character varying(30),
    io_date date,
    weekday integer,
    sat_type character(2),
    in_datetime timestamp without time zone,
    out_datetime timestamp without time zone,
    hour double precision,
    work_hour interval,
    lapse_hour interval,
    leave_day_type bpchar,
    leave_type character(2),
    leave_type_desc bpchar,
    trip_country character(3),
    trip_country_desc character varying(30),
    trip_country_desc1 character varying(30),
    trip_country_desc2 character varying(30),
    trip_remark text,
    shift_type character(2),
    shift_type_desc bpchar,
    shift_day_type character(2),
    shift_remark text,
    duty_type character(2),
    duty_type_desc bpchar,
    duty_sat_type character(2),
    duty_remark text,
    outdoor_type character(2),
    outdoor_type_desc bpchar,
    outdoor_detail text,
    holiday_desc1 character varying(30),
    holiday_desc2 character varying(30)
);


--
-- Name: stock_hist_detail_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.stock_hist_detail_view AS
 SELECT dtype,
    code,
    client1,
    client2,
    model_code,
    ref,
    remark,
    handle_staff,
    receive_staff,
    approve_staff,
    sn
   FROM ( SELECT 'DN'::text AS dtype,
            (d.code)::text AS code,
            s.desc1 AS client1,
            s.desc2 AS client2,
            i.model_code,
            d.po_num AS ref,
            ((((('DN#: '::text || (d.dn_num)::text) || ', Delivery on '::text) || d.delivery_date) || '
Refrence: '::text) || (d.reference_num)::text) AS remark,
            d.created_by AS handle_staff,
            d.created_by AS receive_staff,
            ''::text AS approve_staff,
            i.serial_num AS sn
           FROM ((public.li_supplier_dn d
             LEFT JOIN public.li_supplier_dn_item i ON ((i.supplier_dn_code = d.code)))
             LEFT JOIN public.li_supplier s ON (((s.code)::text = (d.supplier_code)::text)))
        UNION
         SELECT 'AI'::text AS dtype,
            (a.code)::text AS code,
            s.desc1 AS client1,
            s.desc2 AS client2,
            i.model_code,
            a.po_num AS ref,
            ((((('DN#: '::text || (a.dn_num)::text) || ', Delivery on '::text) || a.delivery_date) || '
Refrence: '::text) || (a.reference_num)::text) AS remark,
            a.created_by AS handle_staff,
            a.created_by AS receive_staff,
            ''::text AS approve_staff,
            ''::character varying AS sn
           FROM ((public.li_accessory_stock_in a
             LEFT JOIN public.li_accessory_stock_in_item i ON ((i.accessory_stock_in_code = a.code)))
             LEFT JOIN public.li_supplier s ON (((s.code)::text = (a.supplier_code)::text)))
        UNION
         SELECT 'SO'::text AS dtype,
            (o.key_code)::text AS code,
                CASE
                    WHEN (o.client_code IS NULL) THEN o.desc1
                    ELSE c.name1
                END AS client1,
                CASE
                    WHEN (o.client_code IS NULL) THEN o.desc1
                    ELSE c.name2
                END AS client2,
            i.model_code,
            o.reference_num AS ref,
            ('INV#: '::text || (o.invoice_num)::text) AS remark,
            o.create_staff AS handle_staff,
            o.receive_staff,
            o.approved_by AS approve_staff,
            i.serial_num AS sn
           FROM ((public.li_stock_out o
             LEFT JOIN public.li_stock_out_item i ON ((o.key_code = i.key_code)))
             LEFT JOIN public.li_client c ON ((c.code = o.client_code)))
        UNION
         SELECT 'OT'::text AS dtype,
            (ot.onloan_transfer_code)::text AS code,
            (((cf.name1)::text || ' transfer to '::text) || (ct.name1)::text) AS client1,
            (((cf.name2)::text || ' transfer to '::text) || (ct.name2)::text) AS client2,
            i.model_code,
            so.reference_num AS ref,
            ot.remarks AS remark,
            ''::bpchar AS handle_staff,
            ''::bpchar AS receive_staff,
            ot.approved_by AS approve_staff,
            i.serial_num AS sn
           FROM (((((public.li_onloan_transfer ot
             LEFT JOIN public.li_onloan_transfer_item i ON ((ot.onloan_transfer_code = i.onloan_transfer_code)))
             LEFT JOIN public.li_client cf ON ((cf.code = ot.from_client_code)))
             LEFT JOIN public.li_client ct ON ((ct.code = ot.to_client_code)))
             LEFT JOIN public.li_stock_model_onloan_hist oh ON (((oh.stock_return_code = ot.onloan_transfer_code) AND ((oh.model_code)::text = (i.model_code)::text) AND ((oh.serial_num)::text = (i.serial_num)::text))))
             LEFT JOIN public.li_stock_out so ON ((so.key_code = oh.stock_out_code)))
        UNION
         SELECT 'SR'::text AS dtype,
            (r.key_code)::text AS code,
                CASE
                    WHEN (r.client_code IS NULL) THEN r.desc1
                    ELSE c.name1
                END AS client1,
                CASE
                    WHEN (r.client_code IS NULL) THEN r.desc1
                    ELSE c.name2
                END AS client2,
            i.model_code,
            r.reference_num AS ref,
            r.remarks AS remark,
            r.create_staff AS handle_staff,
            r.return_staff AS receive_staff,
            r.approved_by AS approve_staff,
            i.serial_num AS sn
           FROM ((public.li_stock_return r
             LEFT JOIN public.li_stock_return_item i ON ((r.key_code = i.key_code)))
             LEFT JOIN public.li_client c ON ((c.code = r.client_code)))
        UNION
         SELECT 'WO'::text AS dtype,
            (w.key_code)::text AS code,
            ''::character varying AS client1,
            ''::character varying AS client2,
            i.model_code,
            r.desc1 AS ref,
            w.remark,
            w.staff AS handle_staff,
            w.staff AS receive_staff,
            w.approved_by AS approve_staff,
            i.serial_num AS sn
           FROM ((public.li_writeoff w
             LEFT JOIN public.li_writeoff_item i ON ((w.key_code = i.key_code)))
             LEFT JOIN public.li_reason r ON ((r.code = (w.reason)::bpchar)))
        UNION
         SELECT 'IH'::text AS dtype,
            (h.code)::text AS code,
            ''::character varying AS client1,
            ''::character varying AS client2,
            h.model_code,
            ''::character varying AS ref,
            h.remarks AS remark,
            h.created_by AS handle_staff,
            h.created_by AS receive_staff,
            h.created_by AS approve_staff,
            h.serial_num AS sn
           FROM public.li_in_house_record h) stock_hist_detail;


--
-- Name: stock_onloan_return_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.stock_onloan_return_view AS
 SELECT dtype,
    code,
    create_date,
    return_staff
   FROM ( SELECT 'RT'::text AS dtype,
            li_stock_return.key_code AS code,
            li_stock_return.create_date,
            li_stock_return.return_staff
           FROM public.li_stock_return
        UNION
         SELECT 'OT'::text AS dtype,
            li_onloan_transfer.onloan_transfer_code AS code,
            li_onloan_transfer.created_on AS create_date,
            li_onloan_transfer.created_by AS return_staff
           FROM public.li_onloan_transfer) stock_onloan_return_detail;


--
-- Name: temp1; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.temp1 (
    client_code character(6),
    model_code character varying(16),
    version character varying(20),
    start_use_date date,
    software_add_code character(8)
);


--
-- Name: temp_close; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.temp_close (
    key_value character varying(60),
    datetime timestamp without time zone
);


--
-- Name: test; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.test
    START WITH 3000
    INCREMENT BY 1
    MINVALUE 3000
    MAXVALUE 999999999
    CACHE 1
    CYCLE;


--
-- Name: test_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.test_view AS
 SELECT li_client.code,
    li_client.name1,
    li_client.name2,
        CASE
            WHEN (li_client.status = 'N'::bpchar) THEN 'Normal'::text
            WHEN (li_client.status = 'C'::bpchar) THEN 'Closed'::text
            WHEN (li_client.status = 'U'::bpchar) THEN 'Non User'::text
            ELSE NULL::text
        END AS status,
        CASE
            WHEN (li_client.warranty_type = 'NS'::bpchar) THEN 'Software'::text
            WHEN (li_client.warranty_type = 'NH'::bpchar) THEN 'Hardware'::text
            WHEN (li_client.warranty_type = 'SH'::bpchar) THEN 'Software and Hardware'::text
            WHEN (li_client.warranty_type = 'SS'::bpchar) THEN 'Stop Service'::text
            WHEN (li_client.warranty_type = 'PC'::bpchar) THEN 'Per Call'::text
            ELSE NULL::text
        END AS warranty_type,
    li_client.warranty_end_date,
    li_client.use_date,
    mn_region.desc1,
    li_client.allow_add_hardware_serial
   FROM (public.li_client
     JOIN public.mn_region ON ((li_client.region = mn_region.code)))
  WHERE (mn_region.country_code = 'HKG'::bpchar);


--
-- Name: tmp_incentive; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tmp_incentive (
    staff character(7),
    staff_name character varying(60),
    status character(1),
    prpa text,
    inhouse_count bigint,
    inhouse_incentive double precision,
    preinstallation_count bigint,
    preinstallation_incentive double precision,
    onsite_count bigint,
    onsite_incentive double precision,
    live_run_count bigint,
    live_run_incentive double precision,
    job_count bigint,
    job_incentive double precision,
    subtotal double precision,
    ot_hours double precision,
    ot_deduct double precision,
    adjust_incentive double precision,
    working_hour double precision
);


--
-- Name: travelling_view; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.travelling_view AS
 SELECT mn_travelling.code,
    mn_travelling.staff_code,
    mn_travelling.travel_date,
    mn_travelling.verify_by,
    mn_travelling.verify_on,
    mn_travelling.remark,
    handlestaff.dept AS department_code
   FROM (public.mn_travelling
     JOIN public.mn_staff handlestaff ON ((mn_travelling.staff_code = handlestaff.code)));


--
-- Name: hasp_list max_user; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hasp_list ALTER COLUMN max_user SET DEFAULT nextval('public.hasp_list_max_user_seq'::regclass);


--
-- Name: hasp_list_sz max_user; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hasp_list_sz ALTER COLUMN max_user SET DEFAULT nextval('public.hasp_list_sz_max_user_seq'::regclass);


--
-- Name: chain chain_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chain
    ADD CONSTRAINT chain_pk PRIMARY KEY (code);


--
-- Name: hasp_list hasp_list_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hasp_list
    ADD CONSTRAINT hasp_list_pkey PRIMARY KEY (hasp_id);


--
-- Name: hasp_list_sz hasp_list_s_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hasp_list_sz
    ADD CONSTRAINT hasp_list_s_pkey PRIMARY KEY (hasp_id);


--
-- Name: li_accessories_stock li_accessories_stock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessories_stock
    ADD CONSTRAINT li_accessories_stock_pkey PRIMARY KEY (item_type, model_code);


--
-- Name: li_accessory_stock_in_item li_accessory_stock_in_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessory_stock_in_item
    ADD CONSTRAINT li_accessory_stock_in_item_pkey PRIMARY KEY (accessory_stock_in_code, model_code, line);


--
-- Name: li_accessory_stock_in li_accessory_stock_in_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessory_stock_in
    ADD CONSTRAINT li_accessory_stock_in_pkey PRIMARY KEY (code);


--
-- Name: li_brand li_brand_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_brand
    ADD CONSTRAINT li_brand_pkey PRIMARY KEY (code);


--
-- Name: li_broadband_company li_broadban_company_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_broadband_company
    ADD CONSTRAINT li_broadban_company_pkey PRIMARY KEY (code);


--
-- Name: li_bussiness_partner li_bussiness_partner_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_bussiness_partner
    ADD CONSTRAINT li_bussiness_partner_pkey PRIMARY KEY (code);


--
-- Name: li_bussiness_type li_bussiness_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_bussiness_type
    ADD CONSTRAINT li_bussiness_type_pkey PRIMARY KEY (code);


--
-- Name: li_client_accessories li_client_accessories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_accessories
    ADD CONSTRAINT li_client_accessories_pkey PRIMARY KEY (client_code, model_code, provided_by, stock_out_type);


--
-- Name: li_client_auto_email_log li_client_auto_email_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_auto_email_log
    ADD CONSTRAINT li_client_auto_email_log_pkey PRIMARY KEY (code);


--
-- Name: li_client_auto_email li_client_auto_email_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_auto_email
    ADD CONSTRAINT li_client_auto_email_pkey PRIMARY KEY (client_code, email);


--
-- Name: li_client_auto_report li_client_auto_report_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_auto_report
    ADD CONSTRAINT li_client_auto_report_pkey PRIMARY KEY (client_code, report_id, type);


--
-- Name: li_client_chain li_client_chain_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_chain
    ADD CONSTRAINT li_client_chain_pkey PRIMARY KEY (client_code, code);


--
-- Name: li_client_contact li_client_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_contact
    ADD CONSTRAINT li_client_contact_pkey PRIMARY KEY (client_code, sequence);


--
-- Name: li_client_dn_item li_client_dn_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_item
    ADD CONSTRAINT li_client_dn_item_pkey PRIMARY KEY (dn_code, line);


--
-- Name: li_client_dn_ms_item li_client_dn_ms_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_ms_item
    ADD CONSTRAINT li_client_dn_ms_item_pkey PRIMARY KEY (dn_code, line);


--
-- Name: li_client_dn li_client_dn_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_pkey PRIMARY KEY (dn_code);


--
-- Name: li_client_file li_client_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_file
    ADD CONSTRAINT li_client_file_pkey PRIMARY KEY (client_code, file_index);


--
-- Name: li_client_hardware li_client_hardware_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hardware
    ADD CONSTRAINT li_client_hardware_pkey PRIMARY KEY (client_code, item_key_code);


--
-- Name: li_client_hw_warranty_hist li_client_hw_warranty_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hw_warranty_hist
    ADD CONSTRAINT li_client_hw_warranty_hist_pkey PRIMARY KEY (code);


--
-- Name: li_client_ms_dn_item li_client_ms_dn_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_ms_dn_item
    ADD CONSTRAINT li_client_ms_dn_item_pkey PRIMARY KEY (dn_code, line);


--
-- Name: li_client_octopus_device li_client_octopus_device_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_octopus_device
    ADD CONSTRAINT li_client_octopus_device_pkey PRIMARY KEY (device_id);


--
-- Name: li_client_octopus_dialup_statu li_client_octopus_dialup_statu_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_octopus_dialup_statu
    ADD CONSTRAINT li_client_octopus_dialup_statu_pkey PRIMARY KEY (code);


--
-- Name: li_client_octopus_err li_client_octopus_err_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_octopus_err
    ADD CONSTRAINT li_client_octopus_err_pkey PRIMARY KEY (code);


--
-- Name: li_client_octopus_log li_client_octopus_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_octopus_log
    ADD CONSTRAINT li_client_octopus_log_pkey PRIMARY KEY (code);


--
-- Name: li_client_octopus_version li_client_octopus_version_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_octopus_version
    ADD CONSTRAINT li_client_octopus_version_pkey PRIMARY KEY (client_code, date);


--
-- Name: li_client li_client_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_pkey PRIMARY KEY (code);


--
-- Name: li_client_register_hardware li_client_register_hardware_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register_hardware
    ADD CONSTRAINT li_client_register_hardware_pk PRIMARY KEY (hardware_id);


--
-- Name: li_client_register_loan li_client_register_loan_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register_loan
    ADD CONSTRAINT li_client_register_loan_pkey PRIMARY KEY (license_id);


--
-- Name: li_client_register_loan_type li_client_register_loan_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register_loan_type
    ADD CONSTRAINT li_client_register_loan_type_pkey PRIMARY KEY (code);


--
-- Name: li_client_register li_client_register_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register
    ADD CONSTRAINT li_client_register_pkey PRIMARY KEY (client_code, license_id);


--
-- Name: li_client_remote_ip li_client_remote_ip_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_remote_ip
    ADD CONSTRAINT li_client_remote_ip_pk PRIMARY KEY (client_code);


--
-- Name: li_client_sms li_client_sms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sms
    ADD CONSTRAINT li_client_sms_pkey PRIMARY KEY (client_code, mobile);


--
-- Name: li_client_software li_client_software_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_software
    ADD CONSTRAINT li_client_software_pkey PRIMARY KEY (client_code, model_code, version, licence_code, add_code);


--
-- Name: li_client_stock_transfer_item li_client_stock_transfer_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer_item
    ADD CONSTRAINT li_client_stock_transfer_item_pkey PRIMARY KEY (key_code, item_key_code);


--
-- Name: li_client_stock_transfer li_client_stock_transfer_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer
    ADD CONSTRAINT li_client_stock_transfer_pkey PRIMARY KEY (key_code);


--
-- Name: li_client_stop_service_hist li_client_stop_service_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stop_service_hist
    ADD CONSTRAINT li_client_stop_service_hist_pkey PRIMARY KEY (code);


--
-- Name: li_client_sw_warranty_hist li_client_sw_warranty_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sw_warranty_hist
    ADD CONSTRAINT li_client_sw_warranty_hist_pkey PRIMARY KEY (code);


--
-- Name: li_client_warranty_history li_client_warranty_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_warranty_history
    ADD CONSTRAINT li_client_warranty_history_pkey PRIMARY KEY (code);


--
-- Name: li_client_warranty_hour_hist li_client_warranty_hour_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_warranty_hour_hist
    ADD CONSTRAINT li_client_warranty_hour_history_pkey PRIMARY KEY (code);


--
-- Name: li_client_warranty_hour li_client_warranty_hour_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_warranty_hour
    ADD CONSTRAINT li_client_warranty_hour_pkey PRIMARY KEY (code);


--
-- Name: li_client li_client_web_login_alias_ukey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_web_login_alias_ukey UNIQUE (web_login_alias);


--
-- Name: li_client_web_login li_client_web_login_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_web_login
    ADD CONSTRAINT li_client_web_login_pkey PRIMARY KEY (client_code, username);


--
-- Name: li_equipment_transfer_item li_equipment_transfer_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_transfer_item
    ADD CONSTRAINT li_equipment_transfer_item_pkey PRIMARY KEY (equipment_transfer_code, item_key_code);


--
-- Name: li_equipment_transfer li_equipment_transfer_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_transfer
    ADD CONSTRAINT li_equipment_transfer_pkey PRIMARY KEY (equipment_transfer_code);


--
-- Name: li_equipment_type_item li_equipment_type_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_type_item
    ADD CONSTRAINT li_equipment_type_item_pkey PRIMARY KEY (equipment_type_code, problem_group_code);


--
-- Name: li_equipment_type li_equipment_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_type
    ADD CONSTRAINT li_equipment_type_pkey PRIMARY KEY (code);


--
-- Name: li_generate_number li_generate_number_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_generate_number
    ADD CONSTRAINT li_generate_number_pkey PRIMARY KEY (generate_number, generate_type);


--
-- Name: li_grace_period li_grace_period_desc1_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_grace_period
    ADD CONSTRAINT li_grace_period_desc1_key UNIQUE (desc1);


--
-- Name: li_grace_period li_grace_period_desc2_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_grace_period
    ADD CONSTRAINT li_grace_period_desc2_key UNIQUE (desc2);


--
-- Name: li_grace_period li_grace_period_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_grace_period
    ADD CONSTRAINT li_grace_period_pkey PRIMARY KEY (code);


--
-- Name: li_hasp_key li_hasp_key_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_hasp_key
    ADD CONSTRAINT li_hasp_key_pkey PRIMARY KEY (hasp_type);


--
-- Name: li_holiday li_holiday_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_holiday
    ADD CONSTRAINT li_holiday_pk PRIMARY KEY (holiday);


--
-- Name: li_in_house_quotation_item li_in_house_quotation_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_quotation_item
    ADD CONSTRAINT li_in_house_quotation_item_pkey PRIMARY KEY (code);


--
-- Name: li_in_house_record_action li_in_house_record_action_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_record_action
    ADD CONSTRAINT li_in_house_record_action_pkey PRIMARY KEY (in_house_record_code, code);


--
-- Name: li_in_house_record_file li_in_house_record_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_record_file
    ADD CONSTRAINT li_in_house_record_file_pkey PRIMARY KEY (code);


--
-- Name: li_in_house_record_in_out li_in_house_record_in_out_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_record_in_out
    ADD CONSTRAINT li_in_house_record_in_out_pkey PRIMARY KEY (in_house_record_code, code, in_house);


--
-- Name: li_in_house_record_lock li_in_house_record_lock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_record_lock
    ADD CONSTRAINT li_in_house_record_lock_pkey PRIMARY KEY (code);


--
-- Name: li_in_house_record li_in_house_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_record
    ADD CONSTRAINT li_in_house_record_pkey PRIMARY KEY (code);


--
-- Name: li_in_house_status_history li_in_house_status_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_status_history
    ADD CONSTRAINT li_in_house_status_history_pkey PRIMARY KEY (code);


--
-- Name: li_in_house_wait_part li_in_house_wait_part_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_in_house_wait_part
    ADD CONSTRAINT li_in_house_wait_part_pkey PRIMARY KEY (code);


--
-- Name: li_inhouse_quot_status li_inhouse_quot_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_inhouse_quot_status
    ADD CONSTRAINT li_inhouse_quot_status_pkey PRIMARY KEY (code);


--
-- Name: li_inhouse_repair_status li_inhouse_repair_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_inhouse_repair_status
    ADD CONSTRAINT li_inhouse_repair_status_pkey PRIMARY KEY (code);


--
-- Name: li_inhouse_status li_inhouse_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_inhouse_status
    ADD CONSTRAINT li_inhouse_status_pkey PRIMARY KEY (code);


--
-- Name: li_io_import li_io_import_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_io_import
    ADD CONSTRAINT li_io_import_pkey PRIMARY KEY (code);


--
-- Name: li_item li_item_model_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item
    ADD CONSTRAINT li_item_model_code_key UNIQUE (model_code, serial_num);


--
-- Name: li_item_other_serial li_item_other_serial_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_other_serial
    ADD CONSTRAINT li_item_other_serial_pkey PRIMARY KEY (item_key_code, serial_num);


--
-- Name: li_item li_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item
    ADD CONSTRAINT li_item_pkey PRIMARY KEY (key_code);


--
-- Name: li_item_rfid_tag li_item_rfid_tag_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_rfid_tag
    ADD CONSTRAINT li_item_rfid_tag_pkey PRIMARY KEY (item_key_code, tag_code);


--
-- Name: li_item_source_item li_item_source_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source_item
    ADD CONSTRAINT li_item_source_item_pkey PRIMARY KEY (key_code, line);


--
-- Name: li_item_source li_item_source_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source
    ADD CONSTRAINT li_item_source_pkey PRIMARY KEY (key_code);


--
-- Name: li_item_status_history li_item_status_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_status_history
    ADD CONSTRAINT li_item_status_history_pkey PRIMARY KEY (code);


--
-- Name: li_job_list li_job_list_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_pkey PRIMARY KEY (job_id);


--
-- Name: li_job_order_file li_job_order_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order_file
    ADD CONSTRAINT li_job_order_file_pkey PRIMARY KEY (job_order_code, code);


--
-- Name: li_job_order_item li_job_order_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order_item
    ADD CONSTRAINT li_job_order_item_pkey PRIMARY KEY (job_number, sr_number);


--
-- Name: li_job_order li_job_order_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_pkey PRIMARY KEY (job_number);


--
-- Name: li_lang_text li_lang_text_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_lang_text
    ADD CONSTRAINT li_lang_text_pkey PRIMARY KEY (table_name, table_key, lang_type);


--
-- Name: li_location li_location_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_location
    ADD CONSTRAINT li_location_pkey PRIMARY KEY (code);


--
-- Name: li_ma_quotation_contact li_ma_quotation_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_contact
    ADD CONSTRAINT li_ma_quotation_contact_pkey PRIMARY KEY (quotation_code, sequence);


--
-- Name: li_ma_quotation_discount li_ma_quotation_discount_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_discount
    ADD CONSTRAINT li_ma_quotation_discount_pkey PRIMARY KEY (quotation_code, sequence);


--
-- Name: li_ma_quotation_file li_ma_quotation_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_file
    ADD CONSTRAINT li_ma_quotation_file_pkey PRIMARY KEY (quotation_code, code);


--
-- Name: li_ma_quotation_group li_ma_quotation_group_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_group
    ADD CONSTRAINT li_ma_quotation_group_pkey PRIMARY KEY (quotation_code, sequence);


--
-- Name: li_ma_quotation_item li_ma_quotation_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_item
    ADD CONSTRAINT li_ma_quotation_item_pkey PRIMARY KEY (quotation_code, sequence);


--
-- Name: li_ma_quotation_open_item li_ma_quotation_open_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_open_item
    ADD CONSTRAINT li_ma_quotation_open_item_pkey PRIMARY KEY (code);


--
-- Name: li_ma_quotation_payment li_ma_quotation_payment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_payment
    ADD CONSTRAINT li_ma_quotation_payment_pkey PRIMARY KEY (quotation_code, sequence);


--
-- Name: li_ma_quotation li_ma_quotation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_pkey PRIMARY KEY (quotation_code);


--
-- Name: li_ma_quotation_seito_contact li_ma_quotation_seito_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_seito_contact
    ADD CONSTRAINT li_ma_quotation_seito_contact_pkey PRIMARY KEY (code);


--
-- Name: li_manual_io li_manual_io_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_manual_io
    ADD CONSTRAINT li_manual_io_pkey PRIMARY KEY (code);


--
-- Name: li_model_file li_model_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model_file
    ADD CONSTRAINT li_model_file_pkey PRIMARY KEY (model_code, file_index);


--
-- Name: li_model_ma li_model_ma_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model_ma
    ADD CONSTRAINT li_model_ma_pkey PRIMARY KEY (model_code, model_ma_code);


--
-- Name: li_model li_model_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model
    ADD CONSTRAINT li_model_pkey PRIMARY KEY (code);


--
-- Name: li_onloan_transfer li_onloan_transer_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer
    ADD CONSTRAINT li_onloan_transer_pkey PRIMARY KEY (onloan_transfer_code);


--
-- Name: li_onloan_transfer_item li_onloan_transfer_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer_item
    ADD CONSTRAINT li_onloan_transfer_item_pkey PRIMARY KEY (onloan_transfer_code, line);


--
-- Name: li_part_bill_status li_part_bill_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_bill_status
    ADD CONSTRAINT li_part_bill_status_pkey PRIMARY KEY (code);


--
-- Name: li_part_item li_part_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_item
    ADD CONSTRAINT li_part_item_pkey PRIMARY KEY (part_code, model_code);


--
-- Name: li_part li_part_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part
    ADD CONSTRAINT li_part_pkey PRIMARY KEY (code);


--
-- Name: li_part_serviceman li_part_serviceman_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_serviceman
    ADD CONSTRAINT li_part_serviceman_pkey PRIMARY KEY (serviceman_code, part_code);


--
-- Name: li_part_stock_in_assign_ih li_part_stock_in_assign_ih_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_assign_ih
    ADD CONSTRAINT li_part_stock_in_assign_ih_pkey PRIMARY KEY (part_stock_in_code, part_code, inhouse_code);


--
-- Name: li_part_stock_in_item li_part_stock_in_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_item
    ADD CONSTRAINT li_part_stock_in_item_pkey PRIMARY KEY (part_stock_in_code, part_code);


--
-- Name: li_part_stock_in li_part_stock_in_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in
    ADD CONSTRAINT li_part_stock_in_pkey PRIMARY KEY (code);


--
-- Name: li_part_stock_out_item li_part_stock_out_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out_item
    ADD CONSTRAINT li_part_stock_out_item_pkey PRIMARY KEY (key_code, part_code);


--
-- Name: li_part_stock_out li_part_stock_out_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out
    ADD CONSTRAINT li_part_stock_out_pkey PRIMARY KEY (key_code);


--
-- Name: li_part_writeoff li_part_writeoff_hd_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff
    ADD CONSTRAINT li_part_writeoff_hd_pk PRIMARY KEY (key_code);


--
-- Name: li_part_writeoff_item li_part_writeoff_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff_item
    ADD CONSTRAINT li_part_writeoff_item_pkey PRIMARY KEY (part_writeoff_code, part_code);


--
-- Name: li_position li_position_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_position
    ADD CONSTRAINT li_position_pkey PRIMARY KEY (code);


--
-- Name: li_potential_client_contact li_potential_client_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_contact
    ADD CONSTRAINT li_potential_client_contact_pkey PRIMARY KEY (potential_client_code, sequence);


--
-- Name: li_potential_client_file li_potential_client_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_file
    ADD CONSTRAINT li_potential_client_file_pkey PRIMARY KEY (potential_client_code, code);


--
-- Name: li_potential_client_history li_potential_client_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_history
    ADD CONSTRAINT li_potential_client_history_pkey PRIMARY KEY (potential_client_code, code);


--
-- Name: li_potential_client li_potential_client_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_pkey PRIMARY KEY (code);


--
-- Name: li_problem_group_item li_problem_group_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_group_item
    ADD CONSTRAINT li_problem_group_item_pkey PRIMARY KEY (problem_group_code, problem_set_code);


--
-- Name: li_problem_group li_problem_group_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_group
    ADD CONSTRAINT li_problem_group_pkey PRIMARY KEY (code);


--
-- Name: li_problem_cause li_problem_occur_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_cause
    ADD CONSTRAINT li_problem_occur_pkey PRIMARY KEY (code);


--
-- Name: li_problem_set_item li_problem_set_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_set_item
    ADD CONSTRAINT li_problem_set_item_pkey PRIMARY KEY (problem_code);


--
-- Name: li_problem_set li_problem_set_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_set
    ADD CONSTRAINT li_problem_set_pkey PRIMARY KEY (code);


--
-- Name: li_project_contact li_project_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_contact
    ADD CONSTRAINT li_project_contact_pkey PRIMARY KEY (project_code, sequence);


--
-- Name: li_project_job_client_job li_project_job_client_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client_job
    ADD CONSTRAINT li_project_job_client_job_pkey PRIMARY KEY (project_job_code, client_code, job_index);


--
-- Name: li_project_job_client li_project_job_clientpkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client
    ADD CONSTRAINT li_project_job_clientpkey PRIMARY KEY (project_job_code, client_code);


--
-- Name: li_project_job li_project_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job
    ADD CONSTRAINT li_project_job_pkey PRIMARY KEY (code);


--
-- Name: li_project_job_type li_project_job_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_type
    ADD CONSTRAINT li_project_job_type_pkey PRIMARY KEY (code);


--
-- Name: li_project_outstanding_hist li_project_outstanding_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding_hist
    ADD CONSTRAINT li_project_outstanding_hist_pkey PRIMARY KEY (project_code, outstanding_line, line);


--
-- Name: li_project_outstanding li_project_outstanding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding
    ADD CONSTRAINT li_project_outstanding_pkey PRIMARY KEY (project_code, line);


--
-- Name: li_project li_project_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project
    ADD CONSTRAINT li_project_pkey PRIMARY KEY (code);


--
-- Name: li_project_schedule li_project_schedule_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_schedule
    ADD CONSTRAINT li_project_schedule_pkey PRIMARY KEY (project_code, schedule_code);


--
-- Name: li_project_standby li_project_standby_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_standby
    ADD CONSTRAINT li_project_standby_pkey PRIMARY KEY (project_code, standby_staff, from_datetime);


--
-- Name: li_project_task_hd li_project_task_hd_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task_hd
    ADD CONSTRAINT li_project_task_hd_pkey PRIMARY KEY (code);


--
-- Name: li_project_task li_project_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task
    ADD CONSTRAINT li_project_task_pkey PRIMARY KEY (project_code, task_index);


--
-- Name: li_project_task_task li_project_task_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task_task
    ADD CONSTRAINT li_project_task_task_pkey PRIMARY KEY (project_code, project_task_code);


--
-- Name: li_project_type li_project_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_type
    ADD CONSTRAINT li_project_type_pkey PRIMARY KEY (code);


--
-- Name: li_quotation_group_item li_quotation_group_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_quotation_group_item
    ADD CONSTRAINT li_quotation_group_item_pkey PRIMARY KEY (quotation_group_code, code);


--
-- Name: li_quotation_group li_quotation_group_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_quotation_group
    ADD CONSTRAINT li_quotation_group_pkey PRIMARY KEY (code);


--
-- Name: li_quotation_selection_group li_quotation_selection_group_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_quotation_selection_group
    ADD CONSTRAINT li_quotation_selection_group_pkey PRIMARY KEY (code);


--
-- Name: li_reason li_reason_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_reason
    ADD CONSTRAINT li_reason_pkey PRIMARY KEY (code);


--
-- Name: li_remote_method li_remote_method_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_remote_method
    ADD CONSTRAINT li_remote_method_pkey PRIMARY KEY (code);


--
-- Name: li_repair_record_file li_repair_record_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_repair_record_file
    ADD CONSTRAINT li_repair_record_file_pkey PRIMARY KEY (code);


--
-- Name: li_repair_record_part li_repair_record_part_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_repair_record_part
    ADD CONSTRAINT li_repair_record_part_pkey PRIMARY KEY (in_house_record_action_code, part_code);


--
-- Name: li_repair_record_problem li_repair_record_problem_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_repair_record_problem
    ADD CONSTRAINT li_repair_record_problem_pkey PRIMARY KEY (in_house_record_action_code, code);


--
-- Name: li_report li_report_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_report
    ADD CONSTRAINT li_report_pk PRIMARY KEY (report_id);


--
-- Name: li_rnd_job_file li_rnd_job_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_file
    ADD CONSTRAINT li_rnd_job_file_pkey PRIMARY KEY (job_id, file_index);


--
-- Name: li_rnd_job_module li_rnd_job_module_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_module
    ADD CONSTRAINT li_rnd_job_module_pkey PRIMARY KEY (code);


--
-- Name: li_rnd_job li_rnd_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_pkey PRIMARY KEY (job_id);


--
-- Name: li_rnd_job_version li_rnd_job_version_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_version
    ADD CONSTRAINT li_rnd_job_version_pkey PRIMARY KEY (code);


--
-- Name: li_rnd_job_work_staff li_rnd_job_work_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_work_staff
    ADD CONSTRAINT li_rnd_job_work_staff_pkey PRIMARY KEY (job_id, index);


--
-- Name: li_sale_item_detail li_sale_item_detail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_item_detail
    ADD CONSTRAINT li_sale_item_detail_pkey PRIMARY KEY (sale_item_code, equipment_type_code);


--
-- Name: li_sale_item li_sale_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_item
    ADD CONSTRAINT li_sale_pkey PRIMARY KEY (code);


--
-- Name: li_sale_project_file li_sale_project_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_file
    ADD CONSTRAINT li_sale_project_file_pkey PRIMARY KEY (sale_project_code, code);


--
-- Name: li_sale_project_item li_sale_project_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_item
    ADD CONSTRAINT li_sale_project_item_pkey PRIMARY KEY (sale_project_code, code);


--
-- Name: li_sale_project li_sale_project_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_pkey PRIMARY KEY (code);


--
-- Name: li_sale_project_submit_log li_sale_project_submit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_submit_log
    ADD CONSTRAINT li_sale_project_submit_log_pkey PRIMARY KEY (sale_project_code, code);


--
-- Name: li_sales_lead_contact li_sales_lead_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_contact
    ADD CONSTRAINT li_sales_lead_contact_pkey PRIMARY KEY (sales_lead_code, sequence);


--
-- Name: li_sales_lead_file li_sales_lead_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_file
    ADD CONSTRAINT li_sales_lead_file_pkey PRIMARY KEY (sales_lead_code, code);


--
-- Name: li_sales_lead_history li_sales_lead_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_history
    ADD CONSTRAINT li_sales_lead_history_pkey PRIMARY KEY (sales_lead_code, code);


--
-- Name: li_sales_lead li_sales_lead_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_pkey PRIMARY KEY (code);


--
-- Name: li_sales_project_job_client li_sales_project_job_client_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_client
    ADD CONSTRAINT li_sales_project_job_client_pkey PRIMARY KEY (sales_project_job_code, client_code);


--
-- Name: li_sales_project_job_file li_sales_project_job_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_file
    ADD CONSTRAINT li_sales_project_job_file_pkey PRIMARY KEY (sales_project_job_code, code);


--
-- Name: li_sales_project_job li_sales_project_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_pkey PRIMARY KEY (code);


--
-- Name: li_sales_project_job_submit_log li_sales_project_job_submit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_submit_log
    ADD CONSTRAINT li_sales_project_job_submit_log_pkey PRIMARY KEY (sales_project_job_code, code);


--
-- Name: li_sales_team_member li_sales_team_member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_team_member
    ADD CONSTRAINT li_sales_team_member_pkey PRIMARY KEY (sales_team_code, staff_code);


--
-- Name: li_sales_team li_sales_team_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_team
    ADD CONSTRAINT li_sales_team_pkey PRIMARY KEY (code);


--
-- Name: li_scan_serial li_scan_serial_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_scan_serial
    ADD CONSTRAINT li_scan_serial_pkey PRIMARY KEY (code, model_code, serial_num);


--
-- Name: li_seito_serial li_seito_serial_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_seito_serial
    ADD CONSTRAINT li_seito_serial_pkey PRIMARY KEY (serial);


--
-- Name: li_service_record li_serice_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record
    ADD CONSTRAINT li_serice_record_pkey PRIMARY KEY (sr_number);


--
-- Name: li_serv_equip_model_bal_hist li_serv_equip_model_bal_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_serv_equip_model_bal_hist
    ADD CONSTRAINT li_serv_equip_model_bal_hist_pkey PRIMARY KEY (code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_pkey PRIMARY KEY (code);


--
-- Name: li_service_record_attachment li_service_record_attachment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_attachment
    ADD CONSTRAINT li_service_record_attachment_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_inhouse_col li_service_record_inhouse_collect_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_inhouse_col
    ADD CONSTRAINT li_service_record_inhouse_collect_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_inhouse_ret li_service_record_inhouse_return_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_inhouse_ret
    ADD CONSTRAINT li_service_record_inhouse_return_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_onloan_lend li_service_record_onloan_lend_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_onloan_lend
    ADD CONSTRAINT li_service_record_onloan_lend_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_onloan_ret li_service_record_onloan_return_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_onloan_ret
    ADD CONSTRAINT li_service_record_onloan_return_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_part li_service_record_part_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_part
    ADD CONSTRAINT li_service_record_part_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_problem li_service_record_problem_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_problem
    ADD CONSTRAINT li_service_record_problem_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_se_part_col li_service_record_se_part_col_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_se_part_col
    ADD CONSTRAINT li_service_record_se_part_col_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_se_part_use li_service_record_se_part_use_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_se_part_use
    ADD CONSTRAINT li_service_record_se_part_use_pkey PRIMARY KEY (sr_number, code);


--
-- Name: li_service_record_serviceman li_service_record_serviceman_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_serviceman
    ADD CONSTRAINT li_service_record_serviceman_pkey PRIMARY KEY (sr_number);


--
-- Name: li_serviceman_part_balance_hist li_serviceman_part_balance_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_serviceman_part_balance_hist
    ADD CONSTRAINT li_serviceman_part_balance_hist_pkey PRIMARY KEY (code);


--
-- Name: li_sign_io_backup li_sign_io_backup_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sign_io_backup
    ADD CONSTRAINT li_sign_io_backup_pkey PRIMARY KEY (code);


--
-- Name: li_sign_io li_sign_io_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sign_io
    ADD CONSTRAINT li_sign_io_pkey PRIMARY KEY (code);


--
-- Name: li_sms_io_old li_sms_io_old_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sms_io_old
    ADD CONSTRAINT li_sms_io_old_pkey PRIMARY KEY (code);


--
-- Name: li_sms_io li_sms_io_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sms_io
    ADD CONSTRAINT li_sms_io_pkey PRIMARY KEY (code);


--
-- Name: li_staff_repair_equip_type li_staff_repair_equip_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_staff_repair_equip_type
    ADD CONSTRAINT li_staff_repair_equip_type_pkey PRIMARY KEY (code);


--
-- Name: li_stock_model_action li_stock_model_action_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_model_action
    ADD CONSTRAINT li_stock_model_action_pkey PRIMARY KEY (code);


--
-- Name: li_stock_model_balance_hist li_stock_model_balance_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_model_balance_hist
    ADD CONSTRAINT li_stock_model_balance_hist_pkey PRIMARY KEY (code);


--
-- Name: li_stock_model_onloan_hist li_stock_model_onloan_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_model_onloan_hist
    ADD CONSTRAINT li_stock_model_onloan_hist_pkey PRIMARY KEY (code);


--
-- Name: li_stock_out_file li_stock_out_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_file
    ADD CONSTRAINT li_stock_out_file_pkey PRIMARY KEY (stock_out_code, code);


--
-- Name: li_stock_out_item li_stock_out_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_item
    ADD CONSTRAINT li_stock_out_item_pkey PRIMARY KEY (key_code, line);


--
-- Name: li_stock_out li_stock_out_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out
    ADD CONSTRAINT li_stock_out_pkey PRIMARY KEY (key_code);


--
-- Name: li_stock_out_reserve li_stock_out_reserve_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_reserve
    ADD CONSTRAINT li_stock_out_reserve_pkey PRIMARY KEY (key_code, model_code);


--
-- Name: li_stock_out_tradein li_stock_out_tradein_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_tradein
    ADD CONSTRAINT li_stock_out_tradein_pkey PRIMARY KEY (stock_out_code, line);


--
-- Name: li_stock_part_action li_stock_part_action_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_part_action
    ADD CONSTRAINT li_stock_part_action_pkey PRIMARY KEY (code);


--
-- Name: li_stock_part_balance_hist li_stock_part_balance_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_part_balance_hist
    ADD CONSTRAINT li_stock_part_balance_hist_pkey PRIMARY KEY (code);


--
-- Name: li_stock_return_item li_stock_return_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return_item
    ADD CONSTRAINT li_stock_return_item_pkey PRIMARY KEY (key_code, line);


--
-- Name: li_stock_return li_stock_return_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return
    ADD CONSTRAINT li_stock_return_pkey PRIMARY KEY (key_code);


--
-- Name: li_supplier_dn li_supplier_delivery_note_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier_dn
    ADD CONSTRAINT li_supplier_delivery_note_pkey PRIMARY KEY (code);


--
-- Name: li_supplier_dn_item li_supplier_dn_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier_dn_item
    ADD CONSTRAINT li_supplier_dn_item_pkey PRIMARY KEY (supplier_dn_code, model_code, serial_num);


--
-- Name: li_supplier li_supplier_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier
    ADD CONSTRAINT li_supplier_pkey PRIMARY KEY (code);


--
-- Name: li_system_position li_system_position_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_system_position
    ADD CONSTRAINT li_system_position_pkey PRIMARY KEY (code);


--
-- Name: li_writeoff_file li_writeoff_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff_file
    ADD CONSTRAINT li_writeoff_file_pkey PRIMARY KEY (writeoff_code, code);


--
-- Name: li_writeoff li_writeoff_hd_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff
    ADD CONSTRAINT li_writeoff_hd_pk PRIMARY KEY (key_code, type);


--
-- Name: li_writeoff_item li_writeoff_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff_item
    ADD CONSTRAINT li_writeoff_item_pkey PRIMARY KEY (key_code, type, model_code, serial_num);


--
-- Name: mn_api_user mn_api_user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_api_user
    ADD CONSTRAINT mn_api_user_pkey PRIMARY KEY (staff);


--
-- Name: mn_approval_staff mn_approval_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_approval_staff
    ADD CONSTRAINT mn_approval_staff_pkey PRIMARY KEY (approval_type, approval_staff, line);


--
-- Name: mn_approval_type mn_approval_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_approval_type
    ADD CONSTRAINT mn_approval_type_pkey PRIMARY KEY (code);


--
-- Name: mn_bus mn_bus_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_bus
    ADD CONSTRAINT mn_bus_pkey PRIMARY KEY (bus_company, bus_no);


--
-- Name: mn_bus_route mn_bus_routine_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_bus_route
    ADD CONSTRAINT mn_bus_routine_pkey PRIMARY KEY (bus_company, bus_no, direction, bus_stop_no);


--
-- Name: mn_bus_section_fare mn_bus_section_fare_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_bus_section_fare
    ADD CONSTRAINT mn_bus_section_fare_pkey PRIMARY KEY (bus_company, bus_no, direction, bus_stop_no);


--
-- Name: mn_business_trip_record mn_business_trip_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_business_trip_record
    ADD CONSTRAINT mn_business_trip_record_pkey PRIMARY KEY (code);


--
-- Name: mn_country mn_country_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_country
    ADD CONSTRAINT mn_country_pk PRIMARY KEY (code);


--
-- Name: mn_department mn_department_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_department
    ADD CONSTRAINT mn_department_pk PRIMARY KEY (code);


--
-- Name: mn_disciplined_record mn_disciplined_record_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_disciplined_record
    ADD CONSTRAINT mn_disciplined_record_date_key UNIQUE (date);


--
-- Name: mn_disciplined_record_detail mn_disciplined_record_detail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_disciplined_record_detail
    ADD CONSTRAINT mn_disciplined_record_detail_pkey PRIMARY KEY (disciplined_code, staff);


--
-- Name: mn_disciplined_record mn_disciplined_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_disciplined_record
    ADD CONSTRAINT mn_disciplined_record_pkey PRIMARY KEY (code);


--
-- Name: mn_door_access_log mn_door_access_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_door_access_log
    ADD CONSTRAINT mn_door_access_log_pkey PRIMARY KEY (code);


--
-- Name: mn_door_access mn_door_access_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_door_access
    ADD CONSTRAINT mn_door_access_pkey PRIMARY KEY (door_code, staff_code);


--
-- Name: mn_door mn_door_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_door
    ADD CONSTRAINT mn_door_pkey PRIMARY KEY (code);


--
-- Name: mn_duty_record mn_duty_record_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_record
    ADD CONSTRAINT mn_duty_record_date_key UNIQUE (date);


--
-- Name: mn_duty_record_detail mn_duty_record_detail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_record_detail
    ADD CONSTRAINT mn_duty_record_detail_pkey PRIMARY KEY (duty_code, code);


--
-- Name: mn_duty_record mn_duty_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_record
    ADD CONSTRAINT mn_duty_record_pkey PRIMARY KEY (code);


--
-- Name: mn_duty_request mn_duty_request_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_request
    ADD CONSTRAINT mn_duty_request_pkey PRIMARY KEY (code);


--
-- Name: mn_file2 mn_file2_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_file2
    ADD CONSTRAINT mn_file2_pkey PRIMARY KEY (parent_table_key, table_name, table_key);


--
-- Name: mn_incentive_adjustment mn_incentive_adjustment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_incentive_adjustment
    ADD CONSTRAINT mn_incentive_adjustment_pkey PRIMARY KEY (code, ref_num);


--
-- Name: mn_leave_bal_hist mn_leave_bal_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_bal_hist
    ADD CONSTRAINT mn_leave_bal_hist_pkey PRIMARY KEY (code);


--
-- Name: mn_leave_record_detail mn_leave_record_detail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_record_detail
    ADD CONSTRAINT mn_leave_record_detail_pkey PRIMARY KEY (leave_code, code);


--
-- Name: mn_leave_record mn_leave_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_record
    ADD CONSTRAINT mn_leave_record_pkey PRIMARY KEY (code);


--
-- Name: mn_leave_record_type mn_leave_record_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_record_type
    ADD CONSTRAINT mn_leave_record_type_pkey PRIMARY KEY (code);


--
-- Name: mn_light_rail_fare mn_light_rail_station_fare_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_light_rail_fare
    ADD CONSTRAINT mn_light_rail_station_fare_pkey PRIMARY KEY (from_light_rail_station_id, to_light_rail_station_id);


--
-- Name: mn_light_rail_station mn_light_rail_station_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_light_rail_station
    ADD CONSTRAINT mn_light_rail_station_pkey PRIMARY KEY (id);


--
-- Name: mn_locale mn_locale_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_locale
    ADD CONSTRAINT mn_locale_pkey PRIMARY KEY (fld_locale_code);


--
-- Name: mn_mtr_fare mn_mtr_fare_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_mtr_fare
    ADD CONSTRAINT mn_mtr_fare_pkey PRIMARY KEY (from_mtr_station_id, to_mtr_station_id);


--
-- Name: mn_mtr_line mn_mtr_line_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_mtr_line
    ADD CONSTRAINT mn_mtr_line_pkey PRIMARY KEY (id);


--
-- Name: mn_mtr_line_station mn_mtr_line_station_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_mtr_line_station
    ADD CONSTRAINT mn_mtr_line_station_pkey PRIMARY KEY (mtr_line_id, mtr_station_id);


--
-- Name: mn_mtr_station mn_mtr_station_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_mtr_station
    ADD CONSTRAINT mn_mtr_station_pkey PRIMARY KEY (id);


--
-- Name: mn_notice_log mn_notice_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_notice_log
    ADD CONSTRAINT mn_notice_log_pkey PRIMARY KEY (code);


--
-- Name: mn_notice_mail mn_notice_mail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_notice_mail
    ADD CONSTRAINT mn_notice_mail_pkey PRIMARY KEY (notice_code, email_type, email);


--
-- Name: mn_notice mn_notice_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_notice
    ADD CONSTRAINT mn_notice_pkey PRIMARY KEY (code);


--
-- Name: mn_office_calendar_log mn_office_calendar_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_office_calendar_log
    ADD CONSTRAINT mn_office_calendar_log_pkey PRIMARY KEY (code);


--
-- Name: mn_outdoor_record mn_outdoor_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outdoor_record
    ADD CONSTRAINT mn_outdoor_record_pkey PRIMARY KEY (code);


--
-- Name: mn_outlet_grp_det mn_outlet_grp_d_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet_grp_det
    ADD CONSTRAINT mn_outlet_grp_d_pk PRIMARY KEY (code, outlet);


--
-- Name: mn_outlet_hd mn_outlet_hd_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet_hd
    ADD CONSTRAINT mn_outlet_hd_pk PRIMARY KEY (code);


--
-- Name: mn_outlet mn_outlet_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet
    ADD CONSTRAINT mn_outlet_pk PRIMARY KEY (code);


--
-- Name: mn_position mn_position_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_position
    ADD CONSTRAINT mn_position_pk PRIMARY KEY (code);


--
-- Name: mn_promote mn_promote_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_pk PRIMARY KEY (code, eff_date);


--
-- Name: mn_region mn_region_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_region
    ADD CONSTRAINT mn_region_pk PRIMARY KEY (code);


--
-- Name: mn_report mn_report_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_report
    ADD CONSTRAINT mn_report_pk PRIMARY KEY (report_id);


--
-- Name: mn_right_grp_det mn_right_grp_d_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_right_grp_det
    ADD CONSTRAINT mn_right_grp_d_pk PRIMARY KEY (g_code, r_code);


--
-- Name: mn_right_grp_hd mn_right_grp_hd_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_right_grp_hd
    ADD CONSTRAINT mn_right_grp_hd_pk PRIMARY KEY (code);


--
-- Name: mn_s_rights mn_s_rights_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_s_rights
    ADD CONSTRAINT mn_s_rights_pk PRIMARY KEY (staff, outlet, r_group);


--
-- Name: mn_shift_record mn_shift_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_shift_record
    ADD CONSTRAINT mn_shift_record_pkey PRIMARY KEY (code);


--
-- Name: mn_staff_config mn_staff_cfg_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_config
    ADD CONSTRAINT mn_staff_cfg_pk PRIMARY KEY (staff, key);


--
-- Name: mn_staff_file mn_staff_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_file
    ADD CONSTRAINT mn_staff_file_pkey PRIMARY KEY (staff, file_index);


--
-- Name: mn_staff_fiscal_leave mn_staff_fiscal_leave_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_fiscal_leave
    ADD CONSTRAINT mn_staff_fiscal_leave_pkey PRIMARY KEY (staff, fiscal_year);


--
-- Name: mn_staff_free mn_staff_free_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_free
    ADD CONSTRAINT mn_staff_free_pk PRIMARY KEY (staff);


--
-- Name: mn_staff mn_staff_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_pk PRIMARY KEY (code);


--
-- Name: mn_staff_title_hist mn_staff_title_hist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_title_hist
    ADD CONSTRAINT mn_staff_title_hist_pkey PRIMARY KEY (code);


--
-- Name: mn_system_config mn_system_cfg_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_system_config
    ADD CONSTRAINT mn_system_cfg_pk PRIMARY KEY (key);


--
-- Name: mn_team mn_team_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_team
    ADD CONSTRAINT mn_team_pkey PRIMARY KEY (code);


--
-- Name: mn_travelling_detail mn_travelling_detail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_travelling_detail
    ADD CONSTRAINT mn_travelling_detail_pkey PRIMARY KEY (travelling_code, sequence);


--
-- Name: mn_travelling mn_travelling_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_travelling
    ADD CONSTRAINT mn_travelling_pkey PRIMARY KEY (code);


--
-- Name: mn_working_hour mn_working_hour_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_working_hour
    ADD CONSTRAINT mn_working_hour_pkey PRIMARY KEY (code);


--
-- Name: mn_zimbra_calendar_log mn_zimbra_calendar_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_zimbra_calendar_log
    ADD CONSTRAINT mn_zimbra_calendar_log_pkey PRIMARY KEY (code);


--
-- Name: module_setting module_setting_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.module_setting
    ADD CONSTRAINT module_setting_pk PRIMARY KEY (module, outlet, station, setting);


--
-- Name: prog_setting prog_setting_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prog_setting
    ADD CONSTRAINT prog_setting_pk PRIMARY KEY (outlet, station, setting);


--
-- Name: li_repair_record repair_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_repair_record
    ADD CONSTRAINT repair_record_pkey PRIMARY KEY (code);


--
-- Name: resource_bundle resource_bundle_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resource_bundle
    ADD CONSTRAINT resource_bundle_pk PRIMARY KEY (id);


--
-- Name: io_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX io_date_index ON public.li_sign_io USING btree (io_date);


--
-- Name: li_job_order_job_type_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX li_job_order_job_type_idx ON public.li_job_order USING btree (job_type);


--
-- Name: li_job_order_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX li_job_order_status_idx ON public.li_job_order USING btree (status);


--
-- Name: mark_delete_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mark_delete_idx ON public.mn_leave_record USING btree (mark_delete);


--
-- Name: oper_log_sales_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX oper_log_sales_date_idx ON public.oper_log USING btree (sales_date);


--
-- Name: part_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX part_code_idx ON public.li_part_bill_status USING btree (part_code);


--
-- Name: repair_datetime_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX repair_datetime_idx ON public.li_part_bill_status USING btree (repair_datetime);


--
-- Name: status_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX status_index ON public.li_in_house_status_history USING btree (history_date, inhouse_code, status_type, status);


--
-- Name: li_accessories_stock li_accessories_stock_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessories_stock
    ADD CONSTRAINT li_accessories_stock_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_accessory_stock_in_item li_accessory_stock_in_item_accessory_stock_in_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessory_stock_in_item
    ADD CONSTRAINT li_accessory_stock_in_item_accessory_stock_in_code_fkey FOREIGN KEY (accessory_stock_in_code) REFERENCES public.li_accessory_stock_in(code);


--
-- Name: li_accessory_stock_in_item li_accessory_stock_in_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessory_stock_in_item
    ADD CONSTRAINT li_accessory_stock_in_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_accessory_stock_in li_accessory_stock_in_supplier_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_accessory_stock_in
    ADD CONSTRAINT li_accessory_stock_in_supplier_code_fkey FOREIGN KEY (supplier_code) REFERENCES public.li_supplier(code);


--
-- Name: li_bussiness_partner li_bussiness_partner_country_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_bussiness_partner
    ADD CONSTRAINT li_bussiness_partner_country_code_fkey FOREIGN KEY (country_code) REFERENCES public.mn_country(code);


--
-- Name: li_client_accessories li_client_accessories_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_accessories
    ADD CONSTRAINT li_client_accessories_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_accessories li_client_accessories_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_accessories
    ADD CONSTRAINT li_client_accessories_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_auto_email li_client_auto_email_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_auto_email
    ADD CONSTRAINT li_client_auto_email_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_auto_report li_client_auto_report_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_auto_report
    ADD CONSTRAINT li_client_auto_report_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_chain li_client_chain_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_chain
    ADD CONSTRAINT li_client_chain_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client li_client_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_country_fkey FOREIGN KEY (country) REFERENCES public.mn_country(code);


--
-- Name: li_client_dn li_client_dn_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_dn li_client_dn_delivered_comfirm_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_delivered_comfirm_by_fkey FOREIGN KEY (delivered_comfirm_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_dn_item li_client_dn_item_dn_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_item
    ADD CONSTRAINT li_client_dn_item_dn_code_fkey FOREIGN KEY (dn_code) REFERENCES public.li_client_dn(dn_code);


--
-- Name: li_client_dn_item li_client_dn_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_item
    ADD CONSTRAINT li_client_dn_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_dn li_client_dn_last_modified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_last_modified_by_fkey FOREIGN KEY (last_modified_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_dn li_client_dn_last_reprinted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_last_reprinted_by_fkey FOREIGN KEY (last_reprinted_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_dn_ms_item li_client_dn_ms_item_dn_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_ms_item
    ADD CONSTRAINT li_client_dn_ms_item_dn_code_fkey FOREIGN KEY (dn_code) REFERENCES public.li_client_dn(dn_code);


--
-- Name: li_client_dn_ms_item li_client_dn_ms_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_ms_item
    ADD CONSTRAINT li_client_dn_ms_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_dn_ms_item li_client_dn_ms_item_shop_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn_ms_item
    ADD CONSTRAINT li_client_dn_ms_item_shop_code_fkey FOREIGN KEY (shop_code) REFERENCES public.li_client(code);


--
-- Name: li_client_dn li_client_dn_printed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_dn
    ADD CONSTRAINT li_client_dn_printed_by_fkey FOREIGN KEY (printed_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_file li_client_file_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_file
    ADD CONSTRAINT li_client_file_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_file li_client_file_file_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_file
    ADD CONSTRAINT li_client_file_file_by_fkey FOREIGN KEY (file_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_hardware li_client_hardware_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hardware
    ADD CONSTRAINT li_client_hardware_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_hardware li_client_hardware_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hardware
    ADD CONSTRAINT li_client_hardware_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_client li_client_hasp_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_hasp_type_fkey FOREIGN KEY (hasp_type) REFERENCES public.li_hasp_key(hasp_type);


--
-- Name: li_client_hw_warranty_hist li_client_hw_warranty_hist_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hw_warranty_hist
    ADD CONSTRAINT li_client_hw_warranty_hist_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_hw_warranty_hist li_client_hw_warranty_hist_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_hw_warranty_hist
    ADD CONSTRAINT li_client_hw_warranty_hist_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_client_ms_dn_item li_client_ms_dn_item_dn_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_ms_dn_item
    ADD CONSTRAINT li_client_ms_dn_item_dn_code_fkey FOREIGN KEY (dn_code) REFERENCES public.li_client_dn(dn_code);


--
-- Name: li_client_ms_dn_item li_client_ms_dn_item_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_ms_dn_item
    ADD CONSTRAINT li_client_ms_dn_item_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_client_ms_dn_item li_client_ms_dn_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_ms_dn_item
    ADD CONSTRAINT li_client_ms_dn_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_ms_dn_item li_client_ms_dn_item_shop_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_ms_dn_item
    ADD CONSTRAINT li_client_ms_dn_item_shop_code_fkey FOREIGN KEY (shop_code) REFERENCES public.li_client(code);


--
-- Name: li_client li_client_office_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_office_code_fkey FOREIGN KEY (office_code) REFERENCES public.li_client(code);


--
-- Name: li_client li_client_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client
    ADD CONSTRAINT li_client_region_fkey FOREIGN KEY (region) REFERENCES public.mn_region(code);


--
-- Name: li_client_register li_client_register_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register
    ADD CONSTRAINT li_client_register_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_register_loan li_client_register_loan_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register_loan
    ADD CONSTRAINT li_client_register_loan_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_register_loan li_client_register_loan_loan_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_register_loan
    ADD CONSTRAINT li_client_register_loan_loan_type_fkey FOREIGN KEY (loan_type) REFERENCES public.li_client_register_loan_type(code);


--
-- Name: li_client_sms li_client_sms_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sms
    ADD CONSTRAINT li_client_sms_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_software li_client_software_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_software
    ADD CONSTRAINT li_client_software_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_software li_client_software_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_software
    ADD CONSTRAINT li_client_software_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_stock_transfer li_client_stock_transfer_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer
    ADD CONSTRAINT li_client_stock_transfer_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_stock_transfer li_client_stock_transfer_from_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer
    ADD CONSTRAINT li_client_stock_transfer_from_client_code_fkey FOREIGN KEY (from_client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_stock_transfer_item li_client_stock_transfer_item_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer_item
    ADD CONSTRAINT li_client_stock_transfer_item_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_client_stock_transfer li_client_stock_transfer_to_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_stock_transfer
    ADD CONSTRAINT li_client_stock_transfer_to_client_code_fkey FOREIGN KEY (to_client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_sw_warranty_hist li_client_sw_warranty_hist_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sw_warranty_hist
    ADD CONSTRAINT li_client_sw_warranty_hist_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_sw_warranty_hist li_client_sw_warranty_hist_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sw_warranty_hist
    ADD CONSTRAINT li_client_sw_warranty_hist_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_client_sw_warranty_hist li_client_sw_warranty_hist_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_sw_warranty_hist
    ADD CONSTRAINT li_client_sw_warranty_hist_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_client_warranty_hour li_client_warranty_hour_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_warranty_hour
    ADD CONSTRAINT li_client_warranty_hour_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_client_web_login li_client_web_login_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_client_web_login
    ADD CONSTRAINT li_client_web_login_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_equipment_transfer li_equipment_transfer_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_transfer
    ADD CONSTRAINT li_equipment_transfer_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_equipment_transfer li_equipment_transfer_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_transfer
    ADD CONSTRAINT li_equipment_transfer_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_equipment_transfer li_equipment_transfer_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_transfer
    ADD CONSTRAINT li_equipment_transfer_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_equipment_type_item li_equipment_type_item_equipment_type_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_type_item
    ADD CONSTRAINT li_equipment_type_item_equipment_type_code_fkey FOREIGN KEY (equipment_type_code) REFERENCES public.li_equipment_type(code);


--
-- Name: li_equipment_type_item li_equipment_type_item_problem_group_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_equipment_type_item
    ADD CONSTRAINT li_equipment_type_item_problem_group_code_fkey FOREIGN KEY (problem_group_code) REFERENCES public.li_problem_group(code);


--
-- Name: li_generate_number li_generate_number_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_generate_number
    ADD CONSTRAINT li_generate_number_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_generate_number li_generate_number_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_generate_number
    ADD CONSTRAINT li_generate_number_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_item li_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item
    ADD CONSTRAINT li_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_item_other_serial li_item_other_serial_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_other_serial
    ADD CONSTRAINT li_item_other_serial_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_item_rfid_tag li_item_rfid_tag_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_rfid_tag
    ADD CONSTRAINT li_item_rfid_tag_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_item_source li_item_source_account_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source
    ADD CONSTRAINT li_item_source_account_approved_by_fkey FOREIGN KEY (account_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_item_source li_item_source_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source
    ADD CONSTRAINT li_item_source_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_item_source li_item_source_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source
    ADD CONSTRAINT li_item_source_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_item_source_item li_item_source_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source_item
    ADD CONSTRAINT li_item_source_item_key_code_fkey FOREIGN KEY (key_code) REFERENCES public.li_item_source(key_code);


--
-- Name: li_item_source_item li_item_source_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source_item
    ADD CONSTRAINT li_item_source_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_item_source li_item_source_warranty_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_source
    ADD CONSTRAINT li_item_source_warranty_approved_by_fkey FOREIGN KEY (warranty_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_item_status_history li_item_status_history_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_status_history
    ADD CONSTRAINT li_item_status_history_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_item_status_history li_item_status_history_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_status_history
    ADD CONSTRAINT li_item_status_history_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_item_status_history li_item_status_history_staff_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_item_status_history
    ADD CONSTRAINT li_item_status_history_staff_code_fkey FOREIGN KEY (staff_code) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list li_job_list_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list_attachment li_job_list_attachment_file_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list_attachment
    ADD CONSTRAINT li_job_list_attachment_file_by_fkey FOREIGN KEY (file_by) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list_attachment li_job_list_attachment_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list_attachment
    ADD CONSTRAINT li_job_list_attachment_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.li_job_list(job_id);


--
-- Name: li_job_list li_job_list_comfirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_comfirmed_by_fkey FOREIGN KEY (comfirmed_by) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list li_job_list_created_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_created_staff_fkey FOREIGN KEY (created_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list li_job_list_handle_staff1_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_handle_staff1_fkey FOREIGN KEY (handle_staff1) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list li_job_list_modified_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_modified_staff_fkey FOREIGN KEY (modified_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_job_list li_job_list_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_list
    ADD CONSTRAINT li_job_list_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.mn_staff(code);


--
-- Name: li_job_order li_job_order_act_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_act_staff_fkey FOREIGN KEY (act_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_job_order li_job_order_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_job_order li_job_order_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_job_order li_job_order_follow_job_number_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_follow_job_number_fkey FOREIGN KEY (follow_job_number) REFERENCES public.li_job_order(job_number);


--
-- Name: li_job_order_item li_job_order_item_job_number_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order_item
    ADD CONSTRAINT li_job_order_item_job_number_fkey FOREIGN KEY (job_number) REFERENCES public.li_job_order(job_number);


--
-- Name: li_job_order_item li_job_order_item_sr_number_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order_item
    ADD CONSTRAINT li_job_order_item_sr_number_fkey FOREIGN KEY (sr_number) REFERENCES public.li_service_record(sr_number);


--
-- Name: li_job_order li_job_order_last_modify_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_job_order
    ADD CONSTRAINT li_job_order_last_modify_by_fkey FOREIGN KEY (last_modify_by) REFERENCES public.mn_staff(code);


--
-- Name: li_ma_quotation li_ma_quotation_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_ma_quotation li_ma_quotation_confirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_confirmed_by_fkey FOREIGN KEY (confirmed_by) REFERENCES public.mn_staff(code);


--
-- Name: li_ma_quotation_contact li_ma_quotation_contact_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_contact
    ADD CONSTRAINT li_ma_quotation_contact_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation li_ma_quotation_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_ma_quotation_discount li_ma_quotation_discount_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_discount
    ADD CONSTRAINT li_ma_quotation_discount_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation_file li_ma_quotation_file_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_file
    ADD CONSTRAINT li_ma_quotation_file_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation_file li_ma_quotation_file_upload_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_file
    ADD CONSTRAINT li_ma_quotation_file_upload_by_fkey FOREIGN KEY (upload_by) REFERENCES public.mn_staff(code);


--
-- Name: li_ma_quotation_group li_ma_quotation_group_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_group
    ADD CONSTRAINT li_ma_quotation_group_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation_item li_ma_quotation_item_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_item
    ADD CONSTRAINT li_ma_quotation_item_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_ma_quotation_item li_ma_quotation_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_item
    ADD CONSTRAINT li_ma_quotation_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_ma_quotation_item li_ma_quotation_item_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_item
    ADD CONSTRAINT li_ma_quotation_item_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation_payment li_ma_quotation_payment_quotation_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation_payment
    ADD CONSTRAINT li_ma_quotation_payment_quotation_code_fkey FOREIGN KEY (quotation_code) REFERENCES public.li_ma_quotation(quotation_code);


--
-- Name: li_ma_quotation li_ma_quotation_rejected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES public.mn_staff(code);


--
-- Name: li_ma_quotation li_ma_quotation_signed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_ma_quotation
    ADD CONSTRAINT li_ma_quotation_signed_by_fkey FOREIGN KEY (signed_by) REFERENCES public.mn_staff(code);


--
-- Name: li_model li_model_brand_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model
    ADD CONSTRAINT li_model_brand_code_fkey FOREIGN KEY (brand_code) REFERENCES public.li_brand(code);


--
-- Name: li_model li_model_equipment_type_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model
    ADD CONSTRAINT li_model_equipment_type_code_fkey FOREIGN KEY (equipment_type_code) REFERENCES public.li_equipment_type(code);


--
-- Name: li_model_file li_model_file_file_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model_file
    ADD CONSTRAINT li_model_file_file_by_fkey FOREIGN KEY (file_by) REFERENCES public.mn_staff(code);


--
-- Name: li_model_file li_model_file_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model_file
    ADD CONSTRAINT li_model_file_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_model_ma li_model_ma_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_model_ma
    ADD CONSTRAINT li_model_ma_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_onloan_transfer li_onloan_transer_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer
    ADD CONSTRAINT li_onloan_transer_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_onloan_transfer li_onloan_transer_from_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer
    ADD CONSTRAINT li_onloan_transer_from_client_code_fkey FOREIGN KEY (from_client_code) REFERENCES public.li_client(code);


--
-- Name: li_onloan_transfer li_onloan_transer_to_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer
    ADD CONSTRAINT li_onloan_transer_to_client_code_fkey FOREIGN KEY (to_client_code) REFERENCES public.li_client(code);


--
-- Name: li_onloan_transfer_item li_onloan_transfer_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer_item
    ADD CONSTRAINT li_onloan_transfer_item_key_code_fkey FOREIGN KEY (onloan_transfer_code) REFERENCES public.li_onloan_transfer(onloan_transfer_code);


--
-- Name: li_onloan_transfer_item li_onloan_transfer_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_onloan_transfer_item
    ADD CONSTRAINT li_onloan_transfer_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_part_item li_part_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_item
    ADD CONSTRAINT li_part_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_part_item li_part_item_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_item
    ADD CONSTRAINT li_part_item_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_part_serviceman li_part_serviceman_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_serviceman
    ADD CONSTRAINT li_part_serviceman_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_part_serviceman li_part_serviceman_serviceman_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_serviceman
    ADD CONSTRAINT li_part_serviceman_serviceman_code_fkey FOREIGN KEY (serviceman_code) REFERENCES public.mn_staff(code);


--
-- Name: li_part_stock_in_assign_ih li_part_stock_in_assign_ih_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_assign_ih
    ADD CONSTRAINT li_part_stock_in_assign_ih_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_part_stock_in_assign_ih li_part_stock_in_assign_ih_part_stock_in_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_assign_ih
    ADD CONSTRAINT li_part_stock_in_assign_ih_part_stock_in_code_fkey FOREIGN KEY (part_stock_in_code) REFERENCES public.li_part_stock_in(code);


--
-- Name: li_part_stock_in_item li_part_stock_in_item_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_item
    ADD CONSTRAINT li_part_stock_in_item_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_part_stock_in_item li_part_stock_in_item_part_stock_in_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in_item
    ADD CONSTRAINT li_part_stock_in_item_part_stock_in_code_fkey FOREIGN KEY (part_stock_in_code) REFERENCES public.li_part_stock_in(code);


--
-- Name: li_part_stock_in li_part_stock_in_supplier_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_in
    ADD CONSTRAINT li_part_stock_in_supplier_code_fkey FOREIGN KEY (supplier_code) REFERENCES public.li_supplier(code);


--
-- Name: li_part_stock_out li_part_stock_out_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out
    ADD CONSTRAINT li_part_stock_out_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_part_stock_out li_part_stock_out_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out
    ADD CONSTRAINT li_part_stock_out_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_part_stock_out_item li_part_stock_out_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out_item
    ADD CONSTRAINT li_part_stock_out_item_key_code_fkey FOREIGN KEY (key_code) REFERENCES public.li_part_stock_out(key_code);


--
-- Name: li_part_stock_out_item li_part_stock_out_item_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out_item
    ADD CONSTRAINT li_part_stock_out_item_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_part_stock_out li_part_stock_out_receive_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_stock_out
    ADD CONSTRAINT li_part_stock_out_receive_staff_fkey FOREIGN KEY (receive_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_part li_part_supplier_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part
    ADD CONSTRAINT li_part_supplier_code_fkey FOREIGN KEY (supplier_code) REFERENCES public.li_supplier(code);


--
-- Name: li_part_writeoff li_part_writeoff_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff
    ADD CONSTRAINT li_part_writeoff_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_part_writeoff li_part_writeoff_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff
    ADD CONSTRAINT li_part_writeoff_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_part_writeoff_item li_part_writeoff_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff_item
    ADD CONSTRAINT li_part_writeoff_item_key_code_fkey FOREIGN KEY (part_writeoff_code) REFERENCES public.li_part_writeoff(key_code);


--
-- Name: li_part_writeoff_item li_part_writeoff_item_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_part_writeoff_item
    ADD CONSTRAINT li_part_writeoff_item_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_potential_client_contact li_potential_client_contact_potential_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_contact
    ADD CONSTRAINT li_potential_client_contact_potential_client_code_fkey FOREIGN KEY (potential_client_code) REFERENCES public.li_potential_client(code);


--
-- Name: li_potential_client li_potential_client_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_potential_client_file li_potential_client_file_potential_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_file
    ADD CONSTRAINT li_potential_client_file_potential_client_code_fkey FOREIGN KEY (potential_client_code) REFERENCES public.li_potential_client(code);


--
-- Name: li_potential_client_file li_potential_client_file_upload_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_file
    ADD CONSTRAINT li_potential_client_file_upload_by_fkey FOREIGN KEY (upload_by) REFERENCES public.mn_staff(code);


--
-- Name: li_potential_client_history li_potential_client_history_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_history
    ADD CONSTRAINT li_potential_client_history_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_potential_client_history li_potential_client_history_potential_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client_history
    ADD CONSTRAINT li_potential_client_history_potential_client_code_fkey FOREIGN KEY (potential_client_code) REFERENCES public.li_potential_client(code);


--
-- Name: li_potential_client li_potential_client_last_modified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_last_modified_by_fkey FOREIGN KEY (last_modified_by) REFERENCES public.mn_staff(code);


--
-- Name: li_potential_client li_potential_client_office_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_office_country_fkey FOREIGN KEY (office_country) REFERENCES public.mn_country(code);


--
-- Name: li_potential_client li_potential_client_office_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_office_region_fkey FOREIGN KEY (office_region) REFERENCES public.mn_region(code);


--
-- Name: li_potential_client li_potential_client_salesman_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_salesman_fkey FOREIGN KEY (salesman) REFERENCES public.mn_staff(code);


--
-- Name: li_potential_client li_potential_client_shop_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_shop_country_fkey FOREIGN KEY (shop_country) REFERENCES public.mn_country(code);


--
-- Name: li_potential_client li_potential_client_shop_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_potential_client
    ADD CONSTRAINT li_potential_client_shop_region_fkey FOREIGN KEY (shop_region) REFERENCES public.mn_region(code);


--
-- Name: li_problem_group_item li_problem_group_item_problem_group_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_group_item
    ADD CONSTRAINT li_problem_group_item_problem_group_code_fkey FOREIGN KEY (problem_group_code) REFERENCES public.li_problem_group(code);


--
-- Name: li_problem_group_item li_problem_group_item_problem_set_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_group_item
    ADD CONSTRAINT li_problem_group_item_problem_set_code_fkey FOREIGN KEY (problem_set_code) REFERENCES public.li_problem_set(code);


--
-- Name: li_problem_set_item li_problem_set_item_problem_set_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_problem_set_item
    ADD CONSTRAINT li_problem_set_item_problem_set_code_fkey FOREIGN KEY (problem_set_code) REFERENCES public.li_problem_set(code);


--
-- Name: li_project_contact li_project_contact_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_contact
    ADD CONSTRAINT li_project_contact_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project li_project_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project
    ADD CONSTRAINT li_project_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_job_client li_project_job_client_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client
    ADD CONSTRAINT li_project_job_client_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_project_job_client_job li_project_job_client_job_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client_job
    ADD CONSTRAINT li_project_job_client_job_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_project_job_client_job li_project_job_client_job_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client_job
    ADD CONSTRAINT li_project_job_client_job_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_job_client_job li_project_job_client_job_handle_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client_job
    ADD CONSTRAINT li_project_job_client_job_handle_by_fkey FOREIGN KEY (handle_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_job_client_job li_project_job_client_job_project_job_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client_job
    ADD CONSTRAINT li_project_job_client_job_project_job_code_fkey FOREIGN KEY (project_job_code) REFERENCES public.li_project_job(code);


--
-- Name: li_project_job_client li_project_job_client_project_job_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job_client
    ADD CONSTRAINT li_project_job_client_project_job_code_fkey FOREIGN KEY (project_job_code) REFERENCES public.li_project_job(code);


--
-- Name: li_project_job li_project_job_sales_project_job_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_job
    ADD CONSTRAINT li_project_job_sales_project_job_code_fkey FOREIGN KEY (sales_project_job_code) REFERENCES public.li_sales_project_job(code);


--
-- Name: li_project_outstanding li_project_outstanding_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding
    ADD CONSTRAINT li_project_outstanding_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_outstanding_hist li_project_outstanding_hist_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding_hist
    ADD CONSTRAINT li_project_outstanding_hist_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_outstanding_hist li_project_outstanding_hist_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding_hist
    ADD CONSTRAINT li_project_outstanding_hist_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project_outstanding li_project_outstanding_in_charge_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding
    ADD CONSTRAINT li_project_outstanding_in_charge_fkey FOREIGN KEY (in_charge) REFERENCES public.mn_staff(code);


--
-- Name: li_project_outstanding li_project_outstanding_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_outstanding
    ADD CONSTRAINT li_project_outstanding_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project li_project_project_leader_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project
    ADD CONSTRAINT li_project_project_leader_fkey FOREIGN KEY (project_leader) REFERENCES public.mn_staff(code);


--
-- Name: li_project li_project_sale_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project
    ADD CONSTRAINT li_project_sale_project_code_fkey FOREIGN KEY (sale_project_code) REFERENCES public.li_sale_project(code);


--
-- Name: li_project_schedule li_project_schedule_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_schedule
    ADD CONSTRAINT li_project_schedule_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project_schedule li_project_schedule_schedule_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_schedule
    ADD CONSTRAINT li_project_schedule_schedule_code_fkey FOREIGN KEY (schedule_code) REFERENCES public.li_project_task_hd(code);


--
-- Name: li_project_standby li_project_standby_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_standby
    ADD CONSTRAINT li_project_standby_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project_standby li_project_standby_standby_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_standby
    ADD CONSTRAINT li_project_standby_standby_staff_fkey FOREIGN KEY (standby_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_project_task li_project_task_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task
    ADD CONSTRAINT li_project_task_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_task li_project_task_handle_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task
    ADD CONSTRAINT li_project_task_handle_by_fkey FOREIGN KEY (handle_by) REFERENCES public.mn_staff(code);


--
-- Name: li_project_task li_project_task_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task
    ADD CONSTRAINT li_project_task_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project_task li_project_task_project_task_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task
    ADD CONSTRAINT li_project_task_project_task_code_fkey FOREIGN KEY (project_task_code) REFERENCES public.li_project_task_hd(code);


--
-- Name: li_project_task_task li_project_task_task_project_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task_task
    ADD CONSTRAINT li_project_task_task_project_code_fkey FOREIGN KEY (project_code) REFERENCES public.li_project(code);


--
-- Name: li_project_task_task li_project_task_task_project_task_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project_task_task
    ADD CONSTRAINT li_project_task_task_project_task_code_fkey FOREIGN KEY (project_task_code) REFERENCES public.li_project_task_hd(code);


--
-- Name: li_project li_project_team_leader_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_project
    ADD CONSTRAINT li_project_team_leader_fkey FOREIGN KEY (team_leader) REFERENCES public.mn_staff(code);


--
-- Name: li_quotation_group_item li_quotation_group_item_quotation_group_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_quotation_group_item
    ADD CONSTRAINT li_quotation_group_item_quotation_group_code_fkey FOREIGN KEY (quotation_group_code) REFERENCES public.li_quotation_group(code);


--
-- Name: li_rnd_job li_rnd_job_approve_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_approve_staff_fkey FOREIGN KEY (approve_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_audit_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_audit_staff_fkey FOREIGN KEY (audit_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_rnd_job li_rnd_job_confirm_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_confirm_staff_fkey FOREIGN KEY (confirm_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job_file li_rnd_job_file_file_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_file
    ADD CONSTRAINT li_rnd_job_file_file_by_fkey FOREIGN KEY (file_by) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job_file li_rnd_job_file_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_file
    ADD CONSTRAINT li_rnd_job_file_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.li_rnd_job(job_id);


--
-- Name: li_rnd_job li_rnd_job_free_approve_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_free_approve_staff_fkey FOREIGN KEY (free_approve_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_pmd_finish_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_pmd_finish_staff_fkey FOREIGN KEY (pmd_finish_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_pmd_finish_update_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_pmd_finish_update_staff_fkey FOREIGN KEY (pmd_finish_update_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job li_rnd_job_request_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job
    ADD CONSTRAINT li_rnd_job_request_staff_fkey FOREIGN KEY (request_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job_version li_rnd_job_version_check_release_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_version
    ADD CONSTRAINT li_rnd_job_version_check_release_staff_fkey FOREIGN KEY (check_release_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job_work_staff li_rnd_job_work_staff_estimate_update_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_work_staff
    ADD CONSTRAINT li_rnd_job_work_staff_estimate_update_staff_fkey FOREIGN KEY (estimate_update_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_rnd_job_work_staff li_rnd_job_work_staff_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_work_staff
    ADD CONSTRAINT li_rnd_job_work_staff_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.li_rnd_job(job_id);


--
-- Name: li_rnd_job_work_staff li_rnd_job_work_staff_work_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_rnd_job_work_staff
    ADD CONSTRAINT li_rnd_job_work_staff_work_staff_fkey FOREIGN KEY (work_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_item_detail li_sale_item_detail_equipment_type_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_item_detail
    ADD CONSTRAINT li_sale_item_detail_equipment_type_code_fkey FOREIGN KEY (equipment_type_code) REFERENCES public.li_equipment_type(code);


--
-- Name: li_sale_project li_sale_project_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_sale_project_file li_sale_project_file_upload_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_file
    ADD CONSTRAINT li_sale_project_file_upload_by_fkey FOREIGN KEY (upload_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project_item li_sale_project_item_equipment_type_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_item
    ADD CONSTRAINT li_sale_project_item_equipment_type_code_fkey FOREIGN KEY (equipment_type_code) REFERENCES public.li_equipment_type(code);


--
-- Name: li_sale_project_item li_sale_project_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_item
    ADD CONSTRAINT li_sale_project_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_sale_project li_sale_project_project_accepted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_project_accepted_by_fkey FOREIGN KEY (project_accepted_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project li_sale_project_project_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_project_approved_by_fkey FOREIGN KEY (project_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project li_sale_project_project_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_project_type_fkey FOREIGN KEY (project_type) REFERENCES public.li_project_type(code);


--
-- Name: li_sale_project li_sale_project_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project li_sale_project_sales_manager_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_sales_manager_approved_by_fkey FOREIGN KEY (sales_manager_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project li_sale_project_salesman_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_salesman_approved_by_fkey FOREIGN KEY (salesman_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project li_sale_project_salesman_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project
    ADD CONSTRAINT li_sale_project_salesman_code_fkey FOREIGN KEY (salesman_code) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project_submit_log li_sale_project_submit_log_rejected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_submit_log
    ADD CONSTRAINT li_sale_project_submit_log_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sale_project_submit_log li_sale_project_submit_log_submited_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sale_project_submit_log
    ADD CONSTRAINT li_sale_project_submit_log_submited_by_fkey FOREIGN KEY (submited_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead_contact li_sales_lead_contact_sales_lead_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_contact
    ADD CONSTRAINT li_sales_lead_contact_sales_lead_code_fkey FOREIGN KEY (sales_lead_code) REFERENCES public.li_sales_lead(code);


--
-- Name: li_sales_lead li_sales_lead_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead_file li_sales_lead_file_sales_lead_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_file
    ADD CONSTRAINT li_sales_lead_file_sales_lead_code_fkey FOREIGN KEY (sales_lead_code) REFERENCES public.li_sales_lead(code);


--
-- Name: li_sales_lead_file li_sales_lead_file_upload_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_file
    ADD CONSTRAINT li_sales_lead_file_upload_by_fkey FOREIGN KEY (upload_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead_history li_sales_lead_history_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_history
    ADD CONSTRAINT li_sales_lead_history_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead_history li_sales_lead_history_sales_lead_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead_history
    ADD CONSTRAINT li_sales_lead_history_sales_lead_code_fkey FOREIGN KEY (sales_lead_code) REFERENCES public.li_sales_lead(code);


--
-- Name: li_sales_lead li_sales_lead_last_modified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_last_modified_by_fkey FOREIGN KEY (last_modified_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead li_sales_lead_office_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_office_country_fkey FOREIGN KEY (office_country) REFERENCES public.mn_country(code);


--
-- Name: li_sales_lead li_sales_lead_office_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_office_region_fkey FOREIGN KEY (office_region) REFERENCES public.mn_region(code);


--
-- Name: li_sales_lead li_sales_lead_sales_team_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_sales_team_code_fkey FOREIGN KEY (sales_team_code) REFERENCES public.li_sales_team(code);


--
-- Name: li_sales_lead li_sales_lead_salesman_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_salesman_fkey FOREIGN KEY (salesman) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_lead li_sales_lead_shop_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_shop_country_fkey FOREIGN KEY (shop_country) REFERENCES public.mn_country(code);


--
-- Name: li_sales_lead li_sales_lead_shop_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_lead
    ADD CONSTRAINT li_sales_lead_shop_region_fkey FOREIGN KEY (shop_region) REFERENCES public.mn_region(code);


--
-- Name: li_sales_project_job_client li_sales_project_job_client_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_client
    ADD CONSTRAINT li_sales_project_job_client_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_sales_project_job li_sales_project_job_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_sales_project_job li_sales_project_job_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job_file li_sales_project_job_file_upload_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_file
    ADD CONSTRAINT li_sales_project_job_file_upload_by_fkey FOREIGN KEY (upload_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job li_sales_project_job_project_accepted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_project_accepted_by_fkey FOREIGN KEY (project_accepted_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job li_sales_project_job_project_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_project_approved_by_fkey FOREIGN KEY (project_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job li_sales_project_job_project_job_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_project_job_type_fkey FOREIGN KEY (project_job_type) REFERENCES public.li_project_job_type(code);


--
-- Name: li_sales_project_job li_sales_project_job_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job li_sales_project_job_sales_manager_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_sales_manager_approved_by_fkey FOREIGN KEY (sales_manager_approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job li_sales_project_job_salesman_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job
    ADD CONSTRAINT li_sales_project_job_salesman_code_fkey FOREIGN KEY (salesman_code) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job_submit_log li_sales_project_job_submit_log_rejected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_submit_log
    ADD CONSTRAINT li_sales_project_job_submit_log_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES public.mn_staff(code);


--
-- Name: li_sales_project_job_submit_log li_sales_project_job_submit_log_submited_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_sales_project_job_submit_log
    ADD CONSTRAINT li_sales_project_job_submit_log_submited_by_fkey FOREIGN KEY (submited_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_item_key_code_fkey FOREIGN KEY (item_key_code) REFERENCES public.li_item(key_code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_pick_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_pick_by_fkey FOREIGN KEY (pick_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_receive_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_receive_by_fkey FOREIGN KEY (receive_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_equip_onloan li_service_equip_onloan_return_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_equip_onloan
    ADD CONSTRAINT li_service_equip_onloan_return_by_fkey FOREIGN KEY (return_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_record li_service_record_incentive_verify_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record
    ADD CONSTRAINT li_service_record_incentive_verify_by_fkey FOREIGN KEY (incentive_verify_by) REFERENCES public.mn_staff(code);


--
-- Name: li_service_record_inhouse_col li_service_record_inhouse_col_collect_reason_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_inhouse_col
    ADD CONSTRAINT li_service_record_inhouse_col_collect_reason_code_fkey FOREIGN KEY (collect_reason_code) REFERENCES public.li_reason(code);


--
-- Name: li_service_record_onloan_ret li_service_record_onloan_ret_model_num_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_onloan_ret
    ADD CONSTRAINT li_service_record_onloan_ret_model_num_fkey FOREIGN KEY (model_num) REFERENCES public.li_model(code);


--
-- Name: li_service_record_part li_service_record_part_model_num_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_part
    ADD CONSTRAINT li_service_record_part_model_num_fkey FOREIGN KEY (model_num) REFERENCES public.li_model(code);


--
-- Name: li_service_record_part li_service_record_part_part_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_part
    ADD CONSTRAINT li_service_record_part_part_code_fkey FOREIGN KEY (part_code) REFERENCES public.li_part(code);


--
-- Name: li_service_record_problem li_service_record_problem_model_num_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_problem
    ADD CONSTRAINT li_service_record_problem_model_num_fkey FOREIGN KEY (model_num) REFERENCES public.li_model(code);


--
-- Name: li_service_record_problem li_service_record_problem_problem_cause_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_problem
    ADD CONSTRAINT li_service_record_problem_problem_cause_fkey FOREIGN KEY (problem_cause) REFERENCES public.li_problem_cause(code);


--
-- Name: li_service_record_problem li_service_record_problem_problem_item_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_problem
    ADD CONSTRAINT li_service_record_problem_problem_item_fkey FOREIGN KEY (problem_item) REFERENCES public.li_problem_set_item(problem_code);


--
-- Name: li_service_record_problem li_service_record_problem_problem_set_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_problem
    ADD CONSTRAINT li_service_record_problem_problem_set_fkey FOREIGN KEY (problem_set) REFERENCES public.li_problem_set(code);


--
-- Name: li_service_record_serviceman li_service_record_serviceman_assign_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_serviceman
    ADD CONSTRAINT li_service_record_serviceman_assign_staff_fkey FOREIGN KEY (assign_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_service_record_serviceman li_service_record_serviceman_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_service_record_serviceman
    ADD CONSTRAINT li_service_record_serviceman_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_staff_repair_equip_type li_staff_repair_equip_type_equipment_type_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_staff_repair_equip_type
    ADD CONSTRAINT li_staff_repair_equip_type_equipment_type_code_fkey FOREIGN KEY (equipment_type_code) REFERENCES public.li_equipment_type(code);


--
-- Name: li_staff_repair_equip_type li_staff_repair_equip_type_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_staff_repair_equip_type
    ADD CONSTRAINT li_staff_repair_equip_type_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_out li_stock_out_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out
    ADD CONSTRAINT li_stock_out_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_stock_out li_stock_out_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out
    ADD CONSTRAINT li_stock_out_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_out_item li_stock_out_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_item
    ADD CONSTRAINT li_stock_out_item_key_code_fkey FOREIGN KEY (key_code) REFERENCES public.li_stock_out(key_code);


--
-- Name: li_stock_out_item li_stock_out_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_item
    ADD CONSTRAINT li_stock_out_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_stock_out li_stock_out_receive_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out
    ADD CONSTRAINT li_stock_out_receive_staff_fkey FOREIGN KEY (receive_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_out_reserve li_stock_out_reserve_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_reserve
    ADD CONSTRAINT li_stock_out_reserve_key_code_fkey FOREIGN KEY (key_code) REFERENCES public.li_stock_out(key_code);


--
-- Name: li_stock_out_reserve li_stock_out_reserve_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out_reserve
    ADD CONSTRAINT li_stock_out_reserve_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_stock_out li_stock_out_verify_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_out
    ADD CONSTRAINT li_stock_out_verify_by_fkey FOREIGN KEY (verify_by) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_return li_stock_return_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return
    ADD CONSTRAINT li_stock_return_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_return li_stock_return_client_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return
    ADD CONSTRAINT li_stock_return_client_code_fkey FOREIGN KEY (client_code) REFERENCES public.li_client(code);


--
-- Name: li_stock_return li_stock_return_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return
    ADD CONSTRAINT li_stock_return_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_stock_return_item li_stock_return_item_key_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return_item
    ADD CONSTRAINT li_stock_return_item_key_code_fkey FOREIGN KEY (key_code) REFERENCES public.li_stock_return(key_code);


--
-- Name: li_stock_return_item li_stock_return_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return_item
    ADD CONSTRAINT li_stock_return_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_stock_return li_stock_return_return_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_stock_return
    ADD CONSTRAINT li_stock_return_return_staff_fkey FOREIGN KEY (return_staff) REFERENCES public.mn_staff(code);


--
-- Name: li_supplier li_supplier_country_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier
    ADD CONSTRAINT li_supplier_country_code_fkey FOREIGN KEY (country_code) REFERENCES public.mn_country(code);


--
-- Name: li_supplier_dn_item li_supplier_dn_item_model_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier_dn_item
    ADD CONSTRAINT li_supplier_dn_item_model_code_fkey FOREIGN KEY (model_code) REFERENCES public.li_model(code);


--
-- Name: li_supplier_dn_item li_supplier_dn_item_supplier_dn_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier_dn_item
    ADD CONSTRAINT li_supplier_dn_item_supplier_dn_code_fkey FOREIGN KEY (supplier_dn_code) REFERENCES public.li_supplier_dn(code);


--
-- Name: li_supplier_dn li_supplier_dn_supplier_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_supplier_dn
    ADD CONSTRAINT li_supplier_dn_supplier_code_fkey FOREIGN KEY (supplier_code) REFERENCES public.li_supplier(code);


--
-- Name: li_writeoff li_writeoff_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff
    ADD CONSTRAINT li_writeoff_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.mn_staff(code);


--
-- Name: li_writeoff li_writeoff_reason_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff
    ADD CONSTRAINT li_writeoff_reason_fkey FOREIGN KEY (reason) REFERENCES public.li_reason(code);


--
-- Name: li_writeoff li_writeoff_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.li_writeoff
    ADD CONSTRAINT li_writeoff_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_api_user mn_api_user_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_api_user
    ADD CONSTRAINT mn_api_user_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_business_trip_record mn_business_trip_record_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_business_trip_record
    ADD CONSTRAINT mn_business_trip_record_country_fkey FOREIGN KEY (country) REFERENCES public.mn_country(code);


--
-- Name: mn_business_trip_record mn_business_trip_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_business_trip_record
    ADD CONSTRAINT mn_business_trip_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_business_trip_record mn_business_trip_record_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_business_trip_record
    ADD CONSTRAINT mn_business_trip_record_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_disciplined_record mn_disciplined_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_disciplined_record
    ADD CONSTRAINT mn_disciplined_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_disciplined_record_detail mn_disciplined_record_detail_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_disciplined_record_detail
    ADD CONSTRAINT mn_disciplined_record_detail_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_duty_record mn_duty_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_record
    ADD CONSTRAINT mn_duty_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_duty_record_detail mn_duty_record_detail_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_record_detail
    ADD CONSTRAINT mn_duty_record_detail_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_duty_request mn_duty_request_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_request
    ADD CONSTRAINT mn_duty_request_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_duty_request mn_duty_request_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_request
    ADD CONSTRAINT mn_duty_request_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_duty_request mn_duty_request_verify_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_duty_request
    ADD CONSTRAINT mn_duty_request_verify_staff_fkey FOREIGN KEY (verify_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_incentive_adjustment mn_incentive_adjustment_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_incentive_adjustment
    ADD CONSTRAINT mn_incentive_adjustment_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_incentive_adjustment mn_incentive_adjustment_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_incentive_adjustment
    ADD CONSTRAINT mn_incentive_adjustment_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_incentive_adjustment mn_incentive_adjustment_verify_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_incentive_adjustment
    ADD CONSTRAINT mn_incentive_adjustment_verify_staff_fkey FOREIGN KEY (verify_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_leave_record mn_leave_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_record
    ADD CONSTRAINT mn_leave_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_leave_record mn_leave_record_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_leave_record
    ADD CONSTRAINT mn_leave_record_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_outdoor_record mn_outdoor_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outdoor_record
    ADD CONSTRAINT mn_outdoor_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_outdoor_record mn_outdoor_record_handle_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outdoor_record
    ADD CONSTRAINT mn_outdoor_record_handle_staff_fkey FOREIGN KEY (handle_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_outlet mn_outlet_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet
    ADD CONSTRAINT mn_outlet_code_fkey FOREIGN KEY (code) REFERENCES public.mn_outlet_hd(code);


--
-- Name: mn_outlet_grp_det mn_outlet_grp_det_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet_grp_det
    ADD CONSTRAINT mn_outlet_grp_det_code_fkey FOREIGN KEY (code) REFERENCES public.mn_outlet_hd(code);


--
-- Name: mn_outlet_grp_det mn_outlet_grp_det_outlet_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet_grp_det
    ADD CONSTRAINT mn_outlet_grp_det_outlet_fkey FOREIGN KEY (outlet) REFERENCES public.mn_outlet(code);


--
-- Name: mn_outlet mn_outlet_region_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_outlet
    ADD CONSTRAINT mn_outlet_region_fkey FOREIGN KEY (region) REFERENCES public.mn_region(code);


--
-- Name: mn_promote mn_promote_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_code_fkey FOREIGN KEY (code) REFERENCES public.mn_staff(code);


--
-- Name: mn_promote mn_promote_dept_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_dept_fkey FOREIGN KEY (dept) REFERENCES public.mn_department(code);


--
-- Name: mn_promote mn_promote_input_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_input_staff_fkey FOREIGN KEY (input_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_promote mn_promote_outlet_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_outlet_fkey FOREIGN KEY (outlet) REFERENCES public.mn_outlet(code);


--
-- Name: mn_promote mn_promote_post_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_promote
    ADD CONSTRAINT mn_promote_post_fkey FOREIGN KEY (post) REFERENCES public.mn_position(code);


--
-- Name: mn_region mn_region_country_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_region
    ADD CONSTRAINT mn_region_country_code_fkey FOREIGN KEY (country_code) REFERENCES public.mn_country(code);


--
-- Name: mn_right_grp_det mn_right_grp_det_g_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_right_grp_det
    ADD CONSTRAINT mn_right_grp_det_g_code_fkey FOREIGN KEY (g_code) REFERENCES public.mn_right_grp_hd(code);


--
-- Name: mn_s_rights mn_s_rights_outlet_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_s_rights
    ADD CONSTRAINT mn_s_rights_outlet_fkey FOREIGN KEY (outlet) REFERENCES public.mn_outlet_hd(code);


--
-- Name: mn_s_rights mn_s_rights_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_s_rights
    ADD CONSTRAINT mn_s_rights_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_shift_record mn_shift_record_create_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_shift_record
    ADD CONSTRAINT mn_shift_record_create_staff_fkey FOREIGN KEY (create_staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_shift_record mn_shift_record_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_shift_record
    ADD CONSTRAINT mn_shift_record_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_staff mn_staff_country_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_country_fkey FOREIGN KEY (country) REFERENCES public.mn_country(code);


--
-- Name: mn_staff mn_staff_dept_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_dept_fkey FOREIGN KEY (dept) REFERENCES public.mn_department(code);


--
-- Name: mn_staff_file mn_staff_file_file_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_file
    ADD CONSTRAINT mn_staff_file_file_by_fkey FOREIGN KEY (file_by) REFERENCES public.mn_staff(code);


--
-- Name: mn_staff_file mn_staff_file_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_file
    ADD CONSTRAINT mn_staff_file_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_staff_fiscal_leave mn_staff_fiscal_leave_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_fiscal_leave
    ADD CONSTRAINT mn_staff_fiscal_leave_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_staff_free mn_staff_free_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_free
    ADD CONSTRAINT mn_staff_free_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- Name: mn_staff mn_staff_in_dept_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_in_dept_fkey FOREIGN KEY (in_dept) REFERENCES public.mn_department(code);


--
-- Name: mn_staff mn_staff_in_outlet_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_in_outlet_fkey FOREIGN KEY (in_outlet) REFERENCES public.mn_outlet(code);


--
-- Name: mn_staff mn_staff_in_post_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_in_post_fkey FOREIGN KEY (in_post) REFERENCES public.mn_position(code);


--
-- Name: mn_staff mn_staff_outlet_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_outlet_fkey FOREIGN KEY (outlet) REFERENCES public.mn_outlet(code);


--
-- Name: mn_staff mn_staff_post_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_post_fkey FOREIGN KEY (post) REFERENCES public.mn_position(code);


--
-- Name: mn_staff mn_staff_region1_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_region1_fkey FOREIGN KEY (region1) REFERENCES public.mn_region(code);


--
-- Name: mn_staff mn_staff_region2_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff
    ADD CONSTRAINT mn_staff_region2_fkey FOREIGN KEY (region2) REFERENCES public.mn_region(code);


--
-- Name: mn_staff_title_hist mn_staff_title_hist_dept_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_staff_title_hist
    ADD CONSTRAINT mn_staff_title_hist_dept_fkey FOREIGN KEY (dept) REFERENCES public.mn_department(code);


--
-- Name: mn_team mn_team_dept_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_team
    ADD CONSTRAINT mn_team_dept_fkey FOREIGN KEY (dept) REFERENCES public.mn_department(code);


--
-- Name: mn_working_hour mn_working_hour_staff_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mn_working_hour
    ADD CONSTRAINT mn_working_hour_staff_fkey FOREIGN KEY (staff) REFERENCES public.mn_staff(code);


--
-- PostgreSQL database dump complete
--

\unrestrict nm0plNPKlCFZqhROZewGuJK5etFW3V7viQteutLq4eZfqc2WiLxkbM78h4Y9an8

