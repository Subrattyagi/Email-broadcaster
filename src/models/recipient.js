'use strict';

module.exports = (sequelize, DataTypes) => {
  const Recipient = sequelize.define(
    'Recipient',
    {
      id: {
        type: DataTypes.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      batchId: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM('pending', 'sent', 'failed'),
        allowNull: false,
        defaultValue: 'pending',
      },
      attempts: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      lastError: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      // needed so retry-failed only picks temporary ones
      errorType: {
        type: DataTypes.ENUM('temporary', 'permanent'),
        allowNull: true,
      },
      messageId: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      sentAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'recipients',
    }
  );

  Recipient.associate = (models) => {
    Recipient.belongsTo(models.Batch, { foreignKey: 'batchId', as: 'batch' });
  };

  return Recipient;
};
