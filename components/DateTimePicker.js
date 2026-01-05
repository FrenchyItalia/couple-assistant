// components/DateTimePicker.js

import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import DateTimePickerNative from '@react-native-community/datetimepicker';

const DateTimePicker = ({ 
  value, 
  mode = 'date', 
  onChange, 
  style,
  minimumDate,
  maximumDate,
  display = 'default',
}) => {
  
  if (Platform.OS === 'web') {
    const getInputType = () => {
      switch (mode) {
        case 'time':
          return 'time';
        case 'datetime':
          return 'datetime-local';
        case 'date':
        default:
          return 'date';
      }
    };

    const formatDateForInput = (date) => {
      if (!date || !(date instanceof Date)) {
        return '';
      }

      const d = new Date(date);
      if (isNaN(d.getTime())) {
        return '';
      }

      if (mode === 'time') {
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
      } 
      else if (mode === 'datetime') {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
      } 
      else {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      }
    };

    const formatMinMaxDate = (date) => {
      if (!date) return undefined;
      const d = new Date(date);
      if (isNaN(d.getTime())) return undefined;
      return formatDateForInput(d);
    };

    const handleChange = (event) => {
      const inputValue = event.target.value;
      
      if (!inputValue) {
        return;
      }

      let newDate;

      if (mode === 'time') {
        const [hours, minutes] = inputValue.split(':').map(Number);
        newDate = new Date(value || new Date());
        newDate.setHours(hours, minutes, 0, 0);
      } 
      else {
        newDate = new Date(inputValue);
      }

      if (onChange) {
        onChange(
          { 
            type: 'set',
            nativeEvent: { timestamp: newDate.getTime() } 
          }, 
          newDate
        );
      }
    };

    return (
      <input
        type={getInputType()}
        value={formatDateForInput(value)}
        onChange={handleChange}
        min={formatMinMaxDate(minimumDate)}
        max={formatMinMaxDate(maximumDate)}
        style={{
          padding: 12,
          fontSize: 16,
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: '#ddd',
          borderRadius: 8,
          backgroundColor: '#fff',
          color: '#000',
          width: '100%',
          boxSizing: 'border-box',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          cursor: 'pointer',
          ...StyleSheet.flatten(style),
        }}
      />
    );
  }

  return (
    <DateTimePickerNative
      value={value || new Date()}
      mode={mode}
      onChange={onChange}
      style={style}
      display={display}
      minimumDate={minimumDate}
      maximumDate={maximumDate}
    />
  );
};

export default DateTimePicker;